/** Downloads session lists and public minutes from the Ratsinformationssystem.
 *
 *   bun scripts/fetch.ts work            # every Gremium in gremien.ts
 *   bun scripts/fetch.ts work 83 76      # only these Gremium numbers (__kgrnr)
 *
 * Per Gremium <g> in work/<g>/: list.html and sessions.json (all sessions), members.json (current members),
 * fetched.json (document id of each downloaded PDF), pdfs/<file>.pdf and txt/<file>.txt.
 *
 * Meant to be re-run at any time, e.g. on a schedule:
 * - only minutes that are new, or were republished under a new document id, are downloaded;
 * - file names (<ISO date>_<session id>) never change, whatever else appears in the list later;
 * - files are written atomically, so an interrupted run leaves nothing half-written behind;
 * - a Gremium whose pages can't be loaded keeps its previous data, the others go ahead.
 * The last line of output is a summary; the exit code is 1 only if no Gremium could be loaded at all. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

import { decodeHTML } from 'entities'

import { BASE, GREMIEN } from './gremien.ts'
import { finditer, re, search, strip, sub } from './lib/py.ts'
import { minutesId, parseList, type Session } from './parse.ts'

const DELAY = 1000 // milliseconds between requests, to go easy on the city's server

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

async function get(url: string, tries = 3): Promise<Uint8Array> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'ratsmonitor-mg pipeline' },
        signal: AbortSignal.timeout(60_000),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status} ${r.statusText}`)
      return new Uint8Array(await r.arrayBuffer())
    } catch (e) {
      if (i === tries - 1) throw e
      await Bun.sleep(5000 * (i + 1))
    }
  }
}

/** atomic write: a reader (or a crash) never sees a half-written file */
function write(path: string, data: string | Uint8Array): void {
  writeFileSync(`${path}.part`, data)
  renameSync(`${path}.part`, path)
}

const decode = (b: Uint8Array): string => new TextDecoder().decode(b)

function iso(x: Session): string {
  const [d, m, y] = x.date.split('.')
  return `${y}-${m}-${d}`
}

/** file name of a session's minutes: ISO date and session id, stable no matter what is added later */
const stem = (x: Session): string => `${iso(x)}_${x.ksinr}`

const TAG = re('<[^>]+>')
const MEMBER = re('class="pename">(.*?)</td>(.*?)</tr>', 's')
const PARTY = re('class="smc-t-cn991 pepartei">(.*?)</td>', 's')
const ROLE = re('class="smc-t-cn991 amname">(.*?)</td>', 's')

const cell = (c: string): string => strip(decodeHTML(sub(TAG, '', c)))

/** [[name, Fraktion, Art der Mitarbeit]] from a Gremium's member list (kp0040.asp). The RIS keeps these
 * only for the current Wahlperiode; staff (Verwaltung, Schriftführung) have no Fraktion and are left out. */
export function members(page: string): [string, string, string][] {
  const out: [string, string, string][] = []
  for (const [, name, row] of finditer(MEMBER, page)) {
    const party = search(PARTY, row)
    const role = search(ROLE, row)
    if (party && role) out.push([cell(name), cell(party[1]), cell(role[1])])
  }
  return out
}

/** files from older versions of this script were named <ISO date>.* (or <ISO date>_<id> on days with
 * two sessions): rename them to the stable scheme instead of downloading them again */
function migrate(d: string, sess: Session[]): void {
  const days = new Map<string, number>()
  for (const x of sess) days.set(iso(x), (days.get(iso(x)) ?? 0) + 1)
  for (const x of sess) {
    const next = stem(x)
    if (existsSync(`${d}/txt/${next}.txt`)) continue
    const old = days.get(iso(x)) === 1 ? iso(x) : null
    if (old && existsSync(`${d}/txt/${old}.txt`)) {
      for (const [dir, ext] of [
        ['txt', 'txt'],
        ['pdfs', 'pdf'],
      ]) {
        if (existsSync(`${d}/${dir}/${old}.${ext}`))
          renameSync(`${d}/${dir}/${old}.${ext}`, `${d}/${dir}/${next}.${ext}`)
      }
    }
  }
}

const readJson = <T>(path: string, fallback: T): T =>
  existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback

const PDF = new TextEncoder().encode('%PDF')

/** returns [[date, 'new'|'updated']] of the minutes downloaded in this run */
async function fetchGremium(root: string, g: number): Promise<[string, string][]> {
  const d = `${root}/${g}`
  mkdirSync(`${d}/pdfs`, { recursive: true })
  mkdirSync(`${d}/txt`, { recursive: true })
  const page = await get(`${BASE}/si0041.asp?__kgrnr=${g}&__cwpall=1`)
  const sess = parseList(decode(page))
  const old = readJson<Session[]>(`${d}/sessions.json`, [])
  if (sess.length < old.length * 0.9) {
    // a session list doesn't shrink: an error page or a changed layout
    throw new Error(`session list has ${sess.length} sessions, previously ${old.length}; keeping the old one`)
  }
  for (const x of sess) x.file = stem(x)
  write(`${d}/list.html`, page)
  write(`${d}/sessions.json`, JSON.stringify(sess, null, 1))
  migrate(d, sess)
  await Bun.sleep(DELAY)
  try {
    const mem = members(decode(await get(`${BASE}/kp0040.asp?__kgrnr=${g}`)))
    if (mem.length) write(`${d}/members.json`, JSON.stringify(mem, null, 1))
  } catch (e) {
    console.log(`  ${g}: member list not loaded (${message(e)}), keeping the previous one`)
  }
  const fetched = readJson<Record<string, string>>(`${d}/fetched.json`, {})
  const done: [string, string][] = []
  for (const x of sess) {
    const doc = minutesId(x.docs)
    const file = x.file as string
    const pdf = `${d}/pdfs/${file}.pdf`
    const txt = `${d}/txt/${file}.txt`
    if (!doc) continue
    const have = existsSync(txt)
    if (have && (fetched[file] === undefined || fetched[file] === doc)) {
      fetched[file] = doc // files from before fetched.json existed: assume they are current
      continue
    }
    await Bun.sleep(DELAY)
    let data: Uint8Array
    try {
      data = await get(`${BASE}/getfile.asp?id=${doc}&type=do`)
    } catch (e) {
      console.log(`  ${g} ${x.date}: ${message(e)}`)
      continue
    }
    if (!PDF.every((b, i) => data[i] === b)) {
      console.log(`  ${g} ${x.date}: not a PDF yet`)
      continue
    }
    write(pdf, data)
    const r = Bun.spawnSync(['pdftotext', '-layout', pdf, `${txt}.part`], { stderr: 'inherit' })
    if (!r.success) throw new Error(`pdftotext failed for ${pdf} (exit code ${r.exitCode})`)
    renameSync(`${txt}.part`, txt)
    fetched[file] = doc
    done.push([x.date, have ? 'updated' : 'new'])
    write(`${d}/fetched.json`, JSON.stringify(fetched, null, 1)) // after every file: an interrupted run resumes
  }
  write(`${d}/fetched.json`, JSON.stringify(fetched, null, 1))
  const n = sess.filter(x => existsSync(`${d}/txt/${x.file}.txt`)).length
  console.log(
    `${g} ${GREMIEN.get(g) ?? '?'}: ${sess.length} sessions, ${n} with minutes, ${done.length} downloaded now`,
  )
  for (const [date, what] of done) console.log(`  ${what}: ${GREMIEN.get(g) ?? g} ${date}`)
  return done
}

if (import.meta.main) {
  if (!Bun.which('pdftotext')) {
    console.error('pdftotext not found: install poppler (brew install poppler / apt install poppler-utils)')
    process.exit(1)
  }
  const [root, ...args] = process.argv.slice(2)
  if (!root) {
    console.error('usage: bun scripts/fetch.ts <work dir> [kgrnr …]')
    process.exit(2)
  }
  const gs = args.length ? args.map(Number) : [...GREMIEN.keys()]
  const done: [string, string][] = []
  const failed: number[] = []
  for (const g of gs) {
    try {
      done.push(...(await fetchGremium(root, g)))
    } catch (e) {
      failed.push(g)
      console.log(`${g} ${GREMIEN.get(g) ?? '?'}: FAILED (${message(e)}), keeping its previous data`)
    }
  }
  console.log(
    `fetch: ${done.length} minutes downloaded, ${failed.length} of ${gs.length} Gremien failed` +
      (failed.length ? ` (${failed.join(', ')})` : ''),
  )
  process.exit(failed.length && failed.length === gs.length ? 1 : 0)
}
