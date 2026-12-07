import { useMemo } from 'react'
import { disrupt, members, motions, sessions, speech, votes } from './data'

export type Filters = {
  wps: string[]          // empty = all
  from: number
  to: number
  parties: number[]      // empty = all
  member: number | null  // member index
  topic: number | null
}

export function useFiltered(f: Filters) {
  return useMemo(() => {
    const sOk = sessions.map(s => (f.wps.length === 0 || f.wps.includes(s.wp)) && s.year >= f.from && s.year <= f.to)
    const pOk = (p: number) => f.parties.length === 0 || f.parties.includes(p)
    const tOk = (t: number) => f.topic === null || f.topic === t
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
