import { useMemo } from 'react'

import {
  FIRST_DATE,
  GENDER_LABEL,
  GREMIEN,
  GREMIUM_NAMES,
  LAST_DATE,
  PARTIES,
  PARTY_SLUGS,
  TOPICS,
  WPS,
  WP_SPAN,
  disrupt,
  members,
  motions,
  partyWps,
  sessions,
  slug,
  speech,
  votes,
} from './data'

export type Filters = {
  from: string
  to: string
  parties: number[]
  topics: number[]
  gender: number | null
  gremien: number[]
}

export const initialFilters: Filters = {
  from: FIRST_DATE,
  to: LAST_DATE,
  parties: [],
  topics: [],
  gender: null,
  gremien: [],
}

export type FilterSearch = {
  von?: string
  bis?: string
  fraktion?: string
  thema?: string
  geschlecht?: string
  gremium?: string
}
export const FILTER_KEYS = ['von', 'bis', 'fraktion', 'thema', 'geschlecht', 'gremium'] as const

const TOPIC_SLUGS = TOPICS.map(slug)
const GREMIUM_IDS = GREMIEN.map(g => String(g[0]))
const GENDER_SLUGS: Record<string, number> = { frauen: 1, maenner: 0 }
const DATE = /^\d{4}(-\d{2}-\d{2})?$/

export function validateFilterSearch(search: Record<string, unknown>): FilterSearch {
  const out: FilterSearch = {}
  for (const k of FILTER_KEYS) {
    const v = search[k]
    if (typeof v === 'string' || typeof v === 'number') out[k] = String(v)
  }
  return out
}

const decodeList = (v: string | undefined, slugs: string[]) =>
  [...new Set((v ?? '').split(',').map(s => slugs.indexOf(s.trim().toLowerCase())))].filter(i => i >= 0)
const encodeList = (v: number[], slugs: string[]) => (v.length ? v.map(i => slugs[i]).join(',') : undefined)

export function decodeFilters(s: FilterSearch): Filters {
  let from = s.von && DATE.test(s.von) ? (s.von.length === 4 ? `${s.von}-01-01` : s.von) : FIRST_DATE
  let to = s.bis && DATE.test(s.bis) ? (s.bis.length === 4 ? `${s.bis}-12-31` : s.bis) : LAST_DATE
  if (from > to) [from, to] = [FIRST_DATE, LAST_DATE]
  const gender = s.geschlecht ? GENDER_SLUGS[s.geschlecht.toLowerCase()] : undefined
  return {
    from,
    to,
    parties: decodeList(s.fraktion, PARTY_SLUGS),
    topics: decodeList(s.thema, TOPIC_SLUGS),
    gender: gender ?? null,
    gremien: decodeList(s.gremium, GREMIUM_IDS),
  }
}

export function encodeFilters(f: Filters): Record<keyof FilterSearch, string | undefined> {
  return {
    von: f.from <= FIRST_DATE ? undefined : f.from.endsWith('-01-01') ? f.from.slice(0, 4) : f.from,
    bis: f.to >= LAST_DATE ? undefined : f.to.endsWith('-12-31') ? f.to.slice(0, 4) : f.to,
    fraktion: encodeList(f.parties, PARTY_SLUGS),
    thema: encodeList(f.topics, TOPIC_SLUGS),
    geschlecht: f.gender === null ? undefined : f.gender === 1 ? 'frauen' : 'maenner',
    gremium: encodeList(f.gremien, GREMIUM_IDS),
  }
}

export type TimeRange = Pick<Filters, 'from' | 'to'>
export const FULL_RANGE: TimeRange = { from: FIRST_DATE, to: LAST_DATE }
export const isFullRange = (r: TimeRange) => r.from <= FIRST_DATE && r.to >= LAST_DATE
export const inRange = (r: TimeRange, date: string) => date >= r.from && date <= r.to

export const rangeWps = (r: TimeRange) =>
  isFullRange(r) ? [] : WPS.filter(w => WP_SPAN[w][0] >= r.from && WP_SPAN[w][1] <= r.to)

export function wpsRange(wps: readonly string[]): TimeRange {
  if (wps.length === 0) return FULL_RANGE
  const spans = wps.map(w => WP_SPAN[w])
  const froms = spans.map(s => s[0]).sort(),
    tos = spans.map(s => s[1]).sort()
  return { from: froms[0], to: tos[tos.length - 1] }
}

export function rangeLabel(r: TimeRange) {
  if (isFullRange(r)) return null
  const wps = rangeWps(r)
  const exact = wpsRange(wps)
  if (wps.length && exact.from === r.from && exact.to === r.to)
    return `WP ${wps[0]}${wps.length > 1 ? `–${wps[wps.length - 1]}` : ''}`
  const a = r.from.slice(0, 4),
    b = r.to.slice(0, 4)
  return a === b ? a : `${a}–${b}`
}

/** the active filters as labels, each with the filters that remain when it is removed */
export function activeFilters(f: Filters): [string, Filters][] {
  const time = rangeLabel(f)
  return [
    ...(time ? [[time, { ...f, ...FULL_RANGE }] as [string, Filters]] : []),
    ...f.parties.map(p => [PARTIES[p], { ...f, parties: f.parties.filter(x => x !== p) }] as [string, Filters]),
    ...(f.gender !== null ? [[GENDER_LABEL[f.gender], { ...f, gender: null }] as [string, Filters]] : []),
    ...f.topics.map(t => [TOPICS[t], { ...f, topics: f.topics.filter(x => x !== t) }] as [string, Filters]),
    ...f.gremien.map(g => [GREMIUM_NAMES[g], { ...f, gremien: f.gremien.filter(x => x !== g) }] as [string, Filters]),
  ]
}

export function useFiltered(f: Filters) {
  return useMemo(() => {
    const partySeatedIn = (wp: string) => f.parties.length === 0 || f.parties.some(p => partyWps[p].has(wp))
    const gOk = (g: number) => f.gremien.length === 0 || f.gremien.includes(g)
    const sOk = sessions.map(s => inRange(f, s.date) && partySeatedIn(s.wp) && gOk(s.gremium))
    const pOk = (p: number) => f.parties.length === 0 || f.parties.includes(p)
    const tOk = (t: number) => f.topics.length === 0 || f.topics.includes(t)
    const gOkM = (m: number) => f.gender === null || members[m].gender === f.gender
    const spAllTopics = speech.filter(([s, m]) => sOk[s] && pOk(members[m].party) && gOkM(m))
    const spAnyGender = speech.filter(([s, m, t]) => sOk[s] && tOk(t) && pOk(members[m].party))
    const sp = spAnyGender.filter(([, m]) => gOkM(m))
    const mo = motions.filter(([s, ps, t]) => sOk[s] && tOk(t) && (f.parties.length === 0 || ps.some(pOk)))
    const vo = votes.filter(([s, , t]) => sOk[s] && tOk(t))
    const di = disrupt.filter(([s, , , p, t]) => sOk[s] && tOk(t) && (f.parties.length === 0 || (p >= 0 && pOk(p))))
    const ses = sessions.map((s, i) => ({ ...s, i })).filter(s => sOk[s.i])
    return { sp, spAnyGender, spAllTopics, mo, vo, di, ses, sOk }
  }, [f])
}
export type Filtered = ReturnType<typeof useFiltered>
