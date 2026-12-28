import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

import { decodeHTML } from 'entities'

import { BASE, GREMIEN } from './gremien.ts'
import { finditer, re, search, strip, sub } from './lib/py.ts'
import { minutesId, parseAgenda, parseList, type AgendaItem, type Session } from './parse.ts'

const MIN_LIST_RATIO = 0.9

const DELAY = Number(process.env.RIS_DELAY ?? 1000)

// after this many failed URLs the server is down or has changed: stop asking instead of retrying every page
const MAX_FAILED = 5
let failedUrls = 0

// More new minutes than half a year brings. If the RIS gave every document a new ID, or records.json were incomplete,
// --new must not load all minutes since 2003 at once
const MAX_NEW = 60
let newMinutes = 0
let postponed = 0

type Published = {
  d: string
  g: number
  id: string
  prot: boolean
  pdf: string | null
  /** whether the RIS may still add something: there are no minutes yet, or an Antrag has no result */
  open?: boolean
}
/** --new: records.json by Gremium and file, which tells what is published although no text is there */
let published: Map<string, Published> | null = null

/** what went wrong, for the automatic import (scripts/guard.ts): whole Gremien, and single documents */
export type FetchReport = { failed: number[]; problems: string[] }
const problems: string[] = []

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

async function get(url: string, tries = 3): Promise<Uint8Array> {
  if (failedUrls >= MAX_FAILED) throw new Error(`gave up after ${MAX_FAILED} failed requests`)
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'offenerrat-mg pipeline' },
        signal: AbortSignal.timeout(60_000),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status} ${r.statusText}`)
      return new Uint8Array(await r.arrayBuffer())
    } catch (e) {
      if (i === tries - 1) {
        failedUrls++
        throw e
      }
      await Bun.sleep(5 * DELAY * (i + 1))
    }
  }
}

function write(path: string, data: string | Uint8Array): void {
  writeFileSync(`${path}.part`, data)
  renameSync(`${path}.part`, path)
}

const decode = (b: Uint8Array): string => new TextDecoder().decode(b)

function iso(x: Session): string {
  const [d, m, y] = x.date.split('.')
  return `${y}-${m}-${d}`
}

const stem = (x: Session): string => `${iso(x)}_${x.ksinr}`

const TAG = re('<[^>]+>')
const MEMBER = re('class="pename">(.*?)</td>(.*?)</tr>', 's')
const PARTY = re('class="smc-t-cn991 pepartei">(.*?)</td>', 's')
const ROLE = re('class="smc-t-cn991 amname">(.*?)</td>', 's')

const cell = (c: string): string => strip(decodeHTML(sub(TAG, '', c)))

/** [[name, Fraktion, Art der Mitarbeit]] from a Gremium's member list (kp0040.asp). The RIS keeps these
 * only for the current Wahlperiode. Staff (Verwaltung, Schriftführung) have no Fraktion, so the list skips them. */
export function members(page: string): [string, string, string][] {
  const out: [string, string, string][] = []
  for (const [, name, row] of finditer(MEMBER, page)) {
    const party = search(PARTY, row)
    const role = search(ROLE, row)
    if (party && role) out.push([cell(name), cell(party[1]), cell(role[1])])
  }
  return out
}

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

// the RIS fills in a session's results (Beschluss) some weeks after it; until a year has passed, an agenda that
// still has items without one is loaded again
const AGENDA_SETTLES_DAYS = 365
const today = new Date().toISOString().slice(0, 10)
const daysSince = (date: string): number => (Date.parse(today) - Date.parse(date)) / 86_400_000

/** saves the parsed agenda (si0057.asp) of every past session to agenda/<stem>.json; returns how many were loaded.
 * With --new, only of sessions that are new, recent and still open, or in loaded (their minutes are new) */
async function fetchAgendas(d: string, g: number, sess: Session[], loaded: ReadonlySet<string>): Promise<number> {
  mkdirSync(`${d}/agenda`, { recursive: true })
  let n = 0
  for (const x of sess) {
    if (iso(x) > today) continue
    const file = `${d}/agenda/${x.file}.json`
    const old = readJson<AgendaItem[]>(file, [])
    if (existsSync(file)) {
      // an old agenda no longer changes, even an empty one (only non-public items); a recent one is done once
      // every item has its Beschluss
      const settled = daysSince(iso(x)) > AGENDA_SETTLES_DAYS || (old.length > 0 && old.every(i => i.beschluss))
      if (settled) continue
    } else if (
      published?.has(`${g}/${x.file}`) &&
      (daysSince(iso(x)) > AGENDA_SETTLES_DAYS || !published.get(`${g}/${x.file}`)?.open) &&
      !loaded.has(x.file as string)
    ) {
      continue
    }
    await Bun.sleep(DELAY)
    try {
      const items = parseAgenda(decode(await get(`${BASE}/si0057.asp?__ksinr=${x.ksinr}`)).replace(/\r\n?/g, '\n'))
      // an error page parses as an agenda without items
      if (old.length && !items.length) throw new Error(`no items, previously ${old.length}; keeping the old one`)
      write(file, JSON.stringify(items, null, 1))
      n++
    } catch (e) {
      console.log(`  ${g} ${x.date}: agenda not loaded (${message(e)})`)
      problems.push(`${GREMIEN.get(g) ?? g} ${x.date}: Tagesordnung nicht geladen`)
    }
  }
  return n
}

async function fetchGremium(root: string, g: number): Promise<[string, string][]> {
  const d = `${root}/${g}`
  mkdirSync(`${d}/pdfs`, { recursive: true })
  mkdirSync(`${d}/txt`, { recursive: true })
  const page = await get(`${BASE}/si0041.asp?__kgrnr=${g}&__cwpall=1`)
  const sess = parseList(decode(page))
  const old = readJson<Session[]>(`${d}/sessions.json`, [])
  if (sess.length < old.length * MIN_LIST_RATIO) {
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
    problems.push(`${GREMIEN.get(g) ?? g}: Mitgliederliste nicht geladen`)
  }
  const fetched = readJson<Record<string, string>>(`${d}/fetched.json`, {})
  const done: [string, string][] = []
  const loaded = new Set<string>()
  for (const x of sess) {
    const doc = minutesId(x.docs)
    const file = x.file as string
    const pdf = `${d}/pdfs/${file}.pdf`
    const txt = `${d}/txt/${file}.txt`
    if (!doc) continue
    const known = published?.get(`${g}/${file}`)
    const have = existsSync(txt)
    if (have && (fetched[file] === undefined || fetched[file] === doc)) {
      fetched[file] = doc
      continue
    }
    if (!have && known?.prot && known.pdf === doc) continue
    if (published && newMinutes >= MAX_NEW) {
      postponed++
      continue
    }
    newMinutes++
    await Bun.sleep(DELAY)
    let data: Uint8Array
    try {
      data = await get(`${BASE}/getfile.asp?id=${doc}&type=do`)
    } catch (e) {
      console.log(`  ${g} ${x.date}: ${message(e)}`)
      problems.push(`${GREMIEN.get(g) ?? g} ${x.date}: Niederschrift nicht geladen`)
      continue
    }
    if (!PDF.every((b, i) => data[i] === b)) {
      console.log(`  ${g} ${x.date}: not a PDF yet`)
      problems.push(`${GREMIEN.get(g) ?? g} ${x.date}: Niederschrift verlinkt, aber noch kein PDF`)
      continue
    }
    write(pdf, data)
    const r = Bun.spawnSync(['pdftotext', '-layout', pdf, `${txt}.part`], { stderr: 'inherit' })
    if (!r.success) throw new Error(`pdftotext failed for ${pdf} (exit code ${r.exitCode})`)
    renameSync(`${txt}.part`, txt)
    fetched[file] = doc
    loaded.add(file)
    done.push([x.date, have || known?.prot ? 'updated' : 'new'])
    write(`${d}/fetched.json`, JSON.stringify(fetched, null, 1))
  }
  write(`${d}/fetched.json`, JSON.stringify(fetched, null, 1))
  const agendas = await fetchAgendas(d, g, sess, loaded)
  const n = sess.filter(x => existsSync(`${d}/txt/${x.file}.txt`)).length
  console.log(
    `${g} ${GREMIEN.get(g) ?? '?'}: ${sess.length} sessions, ${n} with minutes, ${done.length} downloaded now, ${agendas} agendas loaded`,
  )
  for (const [date, what] of done) console.log(`  ${what}: ${GREMIEN.get(g) ?? g} ${date}`)
  return done
}

if (import.meta.main) {
  if (!Bun.which('pdftotext')) {
    console.error('pdftotext not found: install poppler (brew install poppler / apt install poppler-utils)')
    process.exit(1)
  }
  const argv = process.argv.slice(2)
  const [root, ...args] = argv.filter(a => a !== '--new')
  if (!root) {
    console.error('usage: bun scripts/fetch.ts <work dir> [--new] [kgrnr …]')
    process.exit(2)
  }
  if (argv.includes('--new')) {
    const { sessions, motions } = JSON.parse(readFileSync(`${root}/records.json`, 'utf8')) as {
      sessions: Published[]
      motions: [sid: string, parties: string[], topic: string, outcome: string][]
    }
    const undecided = new Set(motions.filter(m => m[3] === 'Sonstiges').map(m => m[0]))
    published = new Map(
      sessions.map(s => [`${s.g}/${s.d}_${s.id.split('_').at(-1)}`, { ...s, open: !s.prot || undecided.has(s.id) }]),
    )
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
  if (postponed) problems.push(`${postponed} weitere Niederschriften, weil es mehr als ${MAX_NEW} neue sind`)
  write(`${root}/fetch-report.json`, JSON.stringify({ failed, problems } satisfies FetchReport, null, 1))
  process.exit(failed.length && failed.length === gs.length ? 1 : 0)
}
