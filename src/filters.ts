import { useMemo } from 'react'

import {
  FIRST_DATE,
  LAST_DATE,
  WPS,
  WP_SPAN,
  disrupt,
  members,
  motions,
  partyWps,
  sessions,
  speech,
  votes,
} from './data'

export type Filters = {
  from: string // ISO date, inclusive
  to: string // ISO date, inclusive
  parties: number[] // empty = all
  topics: number[] // empty = all
  gender: number | null // 1 = Frauen, 0 = Männer
  gremien: number[] // indices into GREMIEN; empty = all (Rat and Ausschüsse)
}

export type TimeRange = Pick<Filters, 'from' | 'to'>
export const FULL_RANGE: TimeRange = { from: FIRST_DATE, to: LAST_DATE }
export const isFullRange = (r: TimeRange) => r.from <= FIRST_DATE && r.to >= LAST_DATE
export const inRange = (r: TimeRange, date: string) => date >= r.from && date <= r.to

/** Wahlperioden that lie completely inside the range (none while the whole period is selected) */
export const rangeWps = (r: TimeRange) =>
  isFullRange(r) ? [] : WPS.filter(w => WP_SPAN[w][0] >= r.from && WP_SPAN[w][1] <= r.to)

/** smallest range covering the given Wahlperioden; the whole period when none are given */
export function wpsRange(wps: readonly string[]): TimeRange {
  if (wps.length === 0) return FULL_RANGE
  const spans = wps.map(w => WP_SPAN[w])
  const froms = spans.map(s => s[0]).sort(),
    tos = spans.map(s => s[1]).sort()
  return { from: froms[0], to: tos[tos.length - 1] }
}

/** "WP VIII", "WP VII–IX" or "2010–2014"; null for the whole period */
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

export function useFiltered(f: Filters) {
  return useMemo(() => {
    // with a Fraktion selected, only sessions of Wahlperioden in which it sat in the Rat count
    // (otherwise e.g. "AfD + 2003" would show all 2003 sessions, votes and durations)
    const seated = (wp: string) => f.parties.length === 0 || f.parties.some(p => partyWps[p].has(wp))
    const gOk = (g: number) => f.gremien.length === 0 || f.gremien.includes(g)
    const sOk = sessions.map(s => inRange(f, s.date) && seated(s.wp) && gOk(s.gremium))
    const pOk = (p: number) => f.parties.length === 0 || f.parties.includes(p)
    const tOk = (t: number) => f.topics.length === 0 || f.topics.includes(t)
    // spAll ignores the gender filter: gender charts and everything that lists persons use it,
    // so no individual's recorded gender can be read off by toggling the filter
    const spAll = speech.filter(([s, m, t]) => sOk[s] && tOk(t) && pOk(members[m].party))
    const sp = f.gender === null ? spAll : spAll.filter(([, m]) => members[m].gender === f.gender)
    const mo = motions.filter(([s, ps, t]) => sOk[s] && tOk(t) && (f.parties.length === 0 || ps.some(pOk)))
    const vo = votes.filter(([s, , t]) => sOk[s] && tOk(t))
    const di = disrupt.filter(([s, , , p, t]) => sOk[s] && tOk(t) && (f.parties.length === 0 || (p >= 0 && pOk(p))))
    const ses = sessions.map((s, i) => ({ ...s, i })).filter(s => sOk[s.i])
    return { sp, spAll, mo, vo, di, ses, sOk }
  }, [f])
}
export type Filtered = ReturnType<typeof useFiltered>
