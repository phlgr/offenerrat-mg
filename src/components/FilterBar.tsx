import { useMemo } from 'react'
import { MAIN_PARTIES, PARTIES, TOPICS, WPS, WP_LABEL, YEARS, memberWps, members, partyColor, partyWps, sessions, speech } from '../data'
import type { Filters } from '../filters'

type Props = { f: Filters; set: (f: Filters) => void; reset: () => void }

export function FilterBar({ f, set, reset }: Props) {
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v])

  // members that spoke within the current period/party selection, sorted by activity
  const memberOptions = useMemo(() => {
    const cnt = new Map<number, number>()
    for (const [s, m] of speech) {
      const ses = sessions[s]
      if ((f.wps.length && !f.wps.includes(ses.wp)) || ses.year < f.from || ses.year > f.to) continue
      if (f.parties.length && !f.parties.includes(members[m].party)) continue
      cnt.set(m, (cnt.get(m) ?? 0) + 1)
    }
    return [...cnt.entries()].sort((a, b) => b[1] - a[1])
  }, [f.wps, f.from, f.to, f.parties])

  const seated = (w: string) => (f.member !== null ? memberWps[f.member].has(w)
    : f.parties.length === 0 || f.parties.some(p => partyWps[p].has(w)))
  const who = f.member !== null ? members[f.member].name : f.parties.map(p => PARTIES[p]).join(' / ')

  return (
    <div className="filters" role="search">
      <div className="fgroup">
        <label>Wahlperiode</label>
        <div className="chips">
          {WPS.map(w => (
            <button key={w} className="chip" aria-pressed={f.wps.includes(w)} disabled={!seated(w)}
              title={seated(w) ? WP_LABEL[w] : `${WP_LABEL[w]}: ${who} war in dieser Wahlperiode nicht im Rat`}
              onClick={() => set({ ...f, wps: toggle(f.wps, w) })}>{w}</button>
          ))}
        </div>
      </div>
      <div className="fgroup">
        <label>Jahre</label>
        <div className="chips">
          <select value={f.from} onChange={e => set({ ...f, from: +e.target.value })} aria-label="von">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <span style={{ alignSelf: 'center', color: 'var(--muted)' }}>–</span>
          <select value={f.to} onChange={e => set({ ...f, to: +e.target.value })} aria-label="bis">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>
      <div className="fgroup">
        <label>Fraktion</label>
        <div className="chips">
          {MAIN_PARTIES.map(p => (
            <button key={p} className="chip" aria-pressed={f.parties.includes(p)}
              onClick={() => set({ ...f, parties: toggle(f.parties, p), member: null })}>
              <i style={{ background: partyColor(p) }} />{PARTIES[p]}
            </button>
          ))}
        </div>
      </div>
      <div className="fgroup">
        <label>Mitglied</label>
        <select value={f.member ?? ''} onChange={e => set({ ...f, member: e.target.value === '' ? null : +e.target.value })} style={{ maxWidth: 220 }}>
          <option value="">Alle ({memberOptions.length})</option>
          {f.member !== null && !memberOptions.some(([m]) => m === f.member) && (
            <option value={f.member}>{members[f.member].name} ({PARTIES[members[f.member].party]})</option>
          )}
          {memberOptions.map(([m, n]) => (
            <option key={m} value={m}>{members[m].name} ({PARTIES[members[m].party]}) · {n}</option>
          ))}
        </select>
      </div>
      <div className="fgroup">
        <label>Thema</label>
        <select value={f.topic ?? ''} onChange={e => set({ ...f, topic: e.target.value === '' ? null : +e.target.value })}>
          <option value="">Alle Themen</option>
          {TOPICS.map((t, i) => <option key={t} value={i}>{t}</option>)}
        </select>
      </div>
      <button className="reset" onClick={reset}>Zurücksetzen</button>
    </div>
  )
}
