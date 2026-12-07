/** Parses a SessionNet session list (si0041.asp) into [{date, start, end, text, docs, ksinr}].
 *
 * CLI: bun scripts/parse.ts <list.html> <sessions.json> */
import { readFileSync, writeFileSync } from 'node:fs'

import { decodeHTML } from 'entities'

import { finditer, re, search, strip, sub } from './lib/py.ts'

export type Session = {
  date: string
  start: string | null
  end: string | null
  text: string
  /** [document id, link text] */
  docs: [string, string][]
  ksinr: string
  /** file name of the minutes, set by fetch.ts */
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

/** document id of the public minutes ("Niederschrift öffentlich", spelled several ways), or null */
export function minutesId(docs: readonly (readonly [string, string])[]): string | null {
  return docs.find(([, l]) => l.includes('Niederschrift') && !l.toLowerCase().includes('nicht'))?.[0] ?? null
}

if (import.meta.main) {
  const [src, dst] = process.argv.slice(2)
  // like Python's text mode: universal newlines
  const out = parseList(readFileSync(src, 'utf8').replace(/\r\n?/g, '\n'))
  writeFileSync(dst, JSON.stringify(out, null, 1))
  console.log(out.length)
}
