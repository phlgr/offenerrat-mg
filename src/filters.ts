import { useMemo } from 'react'
import { disrupt, members, memberWps, motions, partyWps, sessions, speech, votes } from './data'

export type Filters = {
  wps: string[]          // empty = all
  from: number
  to: number
  parties: number[]      // empty = all
  member: number | null  // member index
  topics: number[]       // empty = all
}

export function useFiltered(f: Filters) {
  return useMemo(() => {
    // with a Fraktion or member selected, only sessions of Wahlperioden in which they sat in the Rat count
    // (otherwise e.g. "AfD + WP VI" would show all 2003/04 sessions, votes and durations)
    const seated = (wp: string) => (f.member !== null ? memberWps[f.member].has(wp)
      : f.parties.length === 0 || f.parties.some(p => partyWps[p].has(wp)))
    const sOk = sessions.map(s => (f.wps.length === 0 || f.wps.includes(s.wp)) && s.year >= f.from && s.year <= f.to && seated(s.wp))
    const pOk = (p: number) => f.parties.length === 0 || f.parties.includes(p)
    const tOk = (t: number) => f.topics.length === 0 || f.topics.includes(t)
    const sp = speech.filter(([s, m, t]) => sOk[s] && tOk(t) && pOk(members[m].party) && (f.member === null || f.member === m))
    const mo = motions.filter(([s, ps, t]) => sOk[s] && tOk(t) && (f.parties.length === 0 || ps.some(pOk))
      && (f.member === null || ps.includes(members[f.member].party)))
    const vo = votes.filter(([s, , t]) => sOk[s] && tOk(t))
    const di = disrupt.filter(([s, , m, p, t]) => sOk[s] && tOk(t) && (f.parties.length === 0 || (p >= 0 && pOk(p)))
      && (f.member === null || m === f.member))
    const ses = sessions.map((s, i) => ({ ...s, i })).filter(s => sOk[s.i])
    return { sp, mo, vo, di, ses, sOk }
  }, [f])
}
export type Filtered = ReturnType<typeof useFiltered>
