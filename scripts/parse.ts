import { readFileSync, writeFileSync } from 'node:fs'

import { decodeHTML } from 'entities'

import { finditer, re, search, strip, sub } from './lib/py.ts'

export type Session = {
  date: string
  start: string | null
  end: string | null
  text: string
  docs: [id: string, label: string][]
  ksinr: string
  file?: string
}

const TAG = re(String.raw`<[^>]+>`)
const SPACES = re(String.raw`\s+`)
const DATE = re(String.raw`(\d\d\.\d\d\.\d{4})`)
const TIME = re(String.raw`(\d\d:\d\d)-(\d\d:\d\d)`)
const DOC = re(String.raw`<a[^>]*getfile\.asp\?id=(\d+)[^>]*>(.*?)</a>`, 's')
const KSINR = re(String.raw`__ksinr=(\d+)`)
const ROW = re('<tr')

const clean = (h: string): string => strip(sub(SPACES, ' ', decodeHTML(sub(TAG, ' ', h))))

export function parseList(t: string): Session[] {
  const out: Session[] = []
  for (const r of t.split(ROW)) {
    const m = search(DATE, r)
    if (!m || !r.includes('ksinr')) continue
    const txt = clean(r)
    const tm = search(TIME, txt)
    const docs = finditer(DOC, r).map((a): [string, string] => [a[1], clean(a[2])])
    out.push({
      date: m[1],
      start: tm ? tm[1] : null,
      end: tm ? tm[2] : null,
      text: Array.from(txt).slice(0, 250).join(''),
      docs,
      ksinr: (search(KSINR, r) as RegExpExecArray)[1],
    })
  }
  return out
}

/** One public item on a session's agenda (si0057.asp), as the RIS lists it. */
export type AgendaItem = {
  nr: string
  title: string
  beschluss: string | null
  vorlage: string | null
  kvonr: string | null
  ktonr: string | null
}

const AGENDA_ROW = re('<tr class="smc-t-r-l"')
const TOP_NR = re(String.raw`class="tofnum"><span class="badge">(.*?)</span>`, 's')
const TOP_LINK = re(String.raw`<a [^>]*href="to0050\.asp\?__ktonr=(\d+)"[^>]*>(.*?)</a>`, 's')
const TOP_TEXT = re(String.raw`class="tolink">(.*?)</td>`, 's')
const BESCHLUSS = re(String.raw`<strong>Beschluss:</strong>(.*?)</p>`, 's')
const VORLAGE = re(String.raw`<a [^>]*href="vo0050\.asp\?__kvonr=(\d+)"[^>]*>(.*?)</a>`, 's')
const PUBLIC = re(String.raw`^Ö\s*`)

/** the public agenda items of one session; the RIS marks them "Ö 9.1", non-public ones "N 3" */
export function parseAgenda(t: string): AgendaItem[] {
  const out: AgendaItem[] = []
  for (const r of t.split(AGENDA_ROW).slice(1)) {
    const nr = search(TOP_NR, r)
    if (!nr) continue
    const n = clean(nr[1])
    if (!search(PUBLIC, n)) continue
    const link = search(TOP_LINK, r)
    const text = link ? link[2] : (search(TOP_TEXT, r)?.[1] ?? '')
    const title = clean(sub(BESCHLUSS, ' ', text))
    if (!title) continue
    const b = search(BESCHLUSS, r)
    const vo = search(VORLAGE, r)
    out.push({
      nr: sub(PUBLIC, '', n),
      title,
      beschluss: b ? clean(b[1]) || null : null,
      vorlage: vo ? clean(vo[2]) || null : null,
      kvonr: vo ? vo[1] : null,
      ktonr: link ? link[1] : null,
    })
  }
  return out
}

export function minutesId(docs: readonly (readonly [string, string])[]): string | null {
  return docs.find(([, l]) => l.includes('Niederschrift') && !l.toLowerCase().includes('nicht'))?.[0] ?? null
}

if (import.meta.main) {
  const [src, dst] = process.argv.slice(2)
  const out = parseList(readFileSync(src, 'utf8').replace(/\r\n?/g, '\n'))
  writeFileSync(dst, JSON.stringify(out, null, 1))
  console.log(out.length)
}
