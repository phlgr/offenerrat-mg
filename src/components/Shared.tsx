import type { ReactNode } from 'react'
import { PARTIES, TOPICS, partyColor, members } from '../data'
import { memberHref, partyHref } from '../ui'
import { fmtLift, fmtPct, substantive } from '../stats'


export function PartyChip({ p, link = true, children }: { p: number; link?: boolean; children?: ReactNode }) {
  const inner = <><i style={{ background: partyColor(p) }} />{children ?? PARTIES[p]}</>
  return link ? <a className="pchip link" href={partyHref(p)}>{inner}</a> : <span className="pchip">{inner}</span>
}

export function MemberLink({ m, party = true }: { m: number; party?: boolean }) {
  return (
    <a className="pchip link" href={memberHref(m)}>
      <i style={{ background: partyColor(members[m].party) }} />{members[m].name}
      {party && <span className="note">{PARTIES[members[m].party]}</span>}
    </a>
  )
}

export function Kpis({ items }: { items: [ReactNode, string][] }) {
  return <div className="kpis">{items.map(([v, l]) => <div className="kpi" key={l}><b>{v}</b><span>{l}</span></div>)}</div>
}

/**
 * Horizontal bar per topic: own share (bar) vs. a reference share (tick).
 * Sorted by own share; procedural topics are left out.
 */
export function TopicBars({ counts, base, refLabel, color, what = "Wortmeldungen" }: { counts: number[]; base: number[]; refLabel: string; color: string; what?: string }) {
  const own = counts.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)
  const refSum = base.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)
  const rows = TOPICS.map((t, i) => ({ t, i, n: counts[i], s: own ? counts[i] / own : 0, r: refSum ? base[i] / refSum : 0 }))
    .filter(r => substantive(r.i) && (r.n > 0 || r.r > 0.02)).sort((a, b) => b.s - a.s || b.r - a.r)
  const max = Math.max(0.01, ...rows.map(r => Math.max(r.s, r.r)))
  if (!own) return <p className="note">Keine inhaltlich zugeordneten {what}.</p>
  return (
    <div>
      <div className="legend">
        <span><i style={{ background: color }} />Anteil</span>
        <span><i className="tick-legend" />{refLabel}</span>
      </div>
      {rows.map(r => {
        const lift = r.r ? r.s / r.r : 0; const strong = lift >= 1.3 && r.n >= 3
        return (
          <div className="tbar" key={r.i} title={`${r.t}: ${r.n} · ${fmtPct(r.s)} (${refLabel}: ${fmtPct(r.r)})`}>
            <span className="tlabel" style={{ fontWeight: strong ? 600 : 400 }}>{r.t}</span>
            <div className="ttrack">
              <div className="tfill" style={{ width: `${(r.s / max) * 100}%`, background: color }} />
              {r.r > 0 && <div className="ttick" style={{ left: `${(r.r / max) * 100}%` }} />}
            </div>
            <span className="tval">{r.n ? `${fmtPct(r.s)}` : '–'}{strong && <span className="lift"> {fmtLift(lift)}</span>}</span>
          </div>
        )
      })}
      <p className="note" style={{ marginTop: 8 }}>Anteil an den inhaltlich zugeordneten {what} (ohne Formalia und „Sonstiges“). Fett: mindestens 1,3-mal so häufig wie im Vergleich ({refLabel}).</p>
    </div>
  )
}
