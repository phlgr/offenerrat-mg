import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { DISRUPT_TYPES, OUTCOMES, PARTIES, TOPICS, WPS, WP_LABEL, disrupt, members, motions, partyColor, partyWps, sessions, speech } from '../data'
import { fmtDate, fmtPct, focusTopic, nf, spanLabel, topicCounts, yearSpan } from '../stats'
import { Kpis, MemberLink, PartyChip, TopicBars } from '../components/Shared'
import { tooltipStyle } from '../ui'

const OUTCOME_GROUP = (o: number) => (o <= 1 ? 'angenommen' : o === 2 ? 'abgelehnt' : 'ohne Entscheidung')
const GROUP_COLOR: Record<string, string> = { angenommen: 'var(--o0)', abgelehnt: 'var(--o1)', 'ohne Entscheidung': 'var(--o3)' }

export function PartyPage({ p }: { p: number }) {
  const [wps, setWps] = useState<string[]>([])
  const [metric, setMetric] = useState<'speech' | 'motions'>('speech')
  const color = partyColor(p)

  const d = useMemo(() => {
    const sOk = sessions.map(s => (wps.length === 0 || wps.includes(s.wp)) && partyWps[p].has(s.wp))
    const allSp = speech.filter(r => sOk[r[0]])
    const sp = allSp.filter(r => members[r[1]].party === p)
    const allMo = motions.filter(r => sOk[r[0]])
    const mo = allMo.filter(r => r[1].includes(p))
    const di = disrupt.filter(r => sOk[r[0]] && r[3] === p)
    const span = yearSpan(sp.map(r => r[0]).concat(mo.map(r => r[0])))
    // per year
    const years = span ? Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i) : []
    const perYear = new Map(years.map(y => [y, { year: y, Wortmeldungen: 0, Anträge: 0 }]))
    for (const [s] of sp) perYear.get(sessions[s].year)!.Wortmeldungen++
    for (const [s] of mo) perYear.get(sessions[s].year)!.Anträge++
    // members
    const partyCounts = topicCounts(sp)
    const byMember = new Map<number, typeof sp>()
    for (const r of sp) { const a = byMember.get(r[1]) ?? []; a.push(r); byMember.set(r[1], a) }
    const dis = new Map<number, number>(); for (const r of di) if (r[2] >= 0) dis.set(r[2], (dis.get(r[2]) ?? 0) + 1)
    const people = [...byMember.entries()].map(([m, rows]) => ({
      m, n: rows.length, span: yearSpan(rows.map(r => r[0])), focus: focusTopic(topicCounts(rows), partyCounts), dis: dis.get(m) ?? 0,
    })).sort((a, b) => b.n - a.n)
    // motions
    const decided = mo.filter(r => r[3] <= 2)
    const outcome = new Map<string, number>(); for (const r of mo) { const g = OUTCOME_GROUP(r[3]); outcome.set(g, (outcome.get(g) ?? 0) + 1) }
    const partners = new Map<number, number>(); for (const r of mo) for (const q of r[1]) if (q !== p) partners.set(q, (partners.get(q) ?? 0) + 1)
    const disByType = DISRUPT_TYPES.map((_, i) => di.filter(r => r[1] === i).length)
    return {
      sp, mo, di, span, perYear: [...perYear.values()], people, partyCounts,
      allCounts: topicCounts(allSp), moCounts: topicCounts(mo), allMoCounts: topicCounts(allMo),
      shareOfCouncil: allSp.length ? sp.length / allSp.length : 0,
      rate: decided.length ? decided.filter(r => r[3] !== 2).length / decided.length : null,
      solo: mo.filter(r => r[1].length === 1).length,
      outcome, partners: [...partners.entries()].sort((a, b) => b[1] - a[1]), disByType,
      latest: [...mo].sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date)).slice(0, 12),
    }
  }, [p, wps])

  const maxPartner = Math.max(1, ...d.partners.map(x => x[1]))
  const maxDis = Math.max(1, ...d.disByType)
  const outcomeTotal = [...d.outcome.values()].reduce((a, b) => a + b, 0)

  return (
    <>
      <div className="card hero">
        <div>
          <p className="eyebrow">Fraktion</p>
          <h1><span className="swatch" style={{ background: color }} />{PARTIES[p]}</h1>
          <p className="note">Aktiv in den Protokollen: {spanLabel(d.span)}</p>
        </div>
        <div className="fgroup">
          <label>Wahlperiode</label>
          <div className="chips">
            {WPS.map(w => <button key={w} className="chip" aria-pressed={wps.includes(w)} disabled={!partyWps[p].has(w)}
              title={partyWps[p].has(w) ? WP_LABEL[w] : `${WP_LABEL[w]}: ${PARTIES[p]} war in dieser Wahlperiode nicht im Rat`}
              onClick={() => setWps(wps.includes(w) ? wps.filter(x => x !== w) : [...wps, w])}>{w}</button>)}
          </div>
        </div>
      </div>

      <Kpis items={[
        [nf.format(d.sp.length), 'Wortmeldungen'],
        [fmtPct(d.shareOfCouncil), 'aller Wortmeldungen im Rat'],
        [nf.format(d.people.length), 'Mitglieder mit Wortmeldung'],
        [nf.format(d.mo.length), `Anträge (${d.solo} allein)`],
        [d.rate === null ? '–' : fmtPct(d.rate), 'Anträge angenommen (von entschiedenen)'],
        [nf.format(d.di.length), 'Störfeuer-Ereignisse'],
      ]} />

      <div className="grid">
        <div className="card">
          <h2>Themen</h2>
          <p className="sub">Themenmix der Fraktion, verglichen mit dem ganzen Rat im selben Zeitraum</p>
          <div className="seg">
            <button aria-pressed={metric === 'speech'} onClick={() => setMetric('speech')}>Wortmeldungen</button>
            <button aria-pressed={metric === 'motions'} onClick={() => setMetric('motions')}>Anträge</button>
          </div>
          {metric === 'speech'
            ? <TopicBars counts={d.partyCounts} base={d.allCounts} refLabel="Rat gesamt" color={color} />
            : <TopicBars counts={d.moCounts} base={d.allMoCounts} refLabel="alle Anträge" color={color} what="Anträgen" />}
        </div>
        <div className="card">
          <h2>Wortmeldungen pro Jahr</h2>
          <p className="sub">Beratungspunkte, zu denen ein Mitglied der Fraktion gesprochen hat</p>
          <YearBars data={d.perYear} k="Wortmeldungen" color={color} />
          <h2 style={{ marginTop: 16 }}>Anträge pro Jahr</h2>
          <p className="sub">Eigene und gemeinsame Anträge</p>
          <YearBars data={d.perYear} k="Anträge" color={color} />
        </div>
      </div>

      <div className="card">
        <h2>Mitglieder</h2>
        <p className="sub">Alle Mitglieder mit Wortmeldung für die Fraktion {PARTIES[p]}. Schwerpunkt = Thema, das bei der Person deutlich häufiger vorkommt als in der Fraktion. Klick öffnet das Profil</p>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>#</th><th>Name</th><th className="num">Wortmeldungen</th><th>Schwerpunkt</th><th className="num">Störfeuer</th><th>aktiv</th></tr></thead>
            <tbody>{d.people.map((r, i) => (
              <tr key={r.m}>
                <td className="note">{i + 1}</td><td><MemberLink m={r.m} party={false} /></td>
                <td className="num">{r.n}</td><td className="note">{r.focus === null ? '–' : TOPICS[r.focus]}</td>
                <td className="num">{r.dis || ''}</td><td className="note">{spanLabel(r.span)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>

      <div className="grid">
        <div className="card">
          <h2>Anträge</h2>
          <p className="sub">Ergebnis der {nf.format(outcomeTotal)} Anträge, an denen die Fraktion {PARTIES[p]} beteiligt war</p>
          <div className="stackbar">
            {['angenommen', 'abgelehnt', 'ohne Entscheidung'].map(g => d.outcome.get(g) ? (
              <div key={g} style={{ flex: d.outcome.get(g), background: GROUP_COLOR[g] }} title={`${g}: ${d.outcome.get(g)}`} />) : null)}
          </div>
          <div className="legend" style={{ marginTop: 6 }}>
            {['angenommen', 'abgelehnt', 'ohne Entscheidung'].map(g => <span key={g}><i style={{ background: GROUP_COLOR[g] }} />{g} {d.outcome.get(g) ?? 0}</span>)}
          </div>
          <h2 style={{ marginTop: 16 }}>Gemeinsame Anträge mit</h2>
          <p className="sub">Wie oft die Fraktion zusammen mit einer anderen einen Antrag gestellt hat</p>
          {d.partners.length === 0 ? <p className="note">Keine gemeinsamen Anträge.</p> : d.partners.map(([q, n]) => (
            <div className="hbar" key={q}>
              <PartyChip p={q} />
              <div className="track" style={{ width: `${(n / maxPartner) * 100}%` }}><div style={{ flex: 1, background: partyColor(q) }} /></div>
              <span className="note">{n}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Letzte Anträge</h2>
          <p className="sub">Datum, Thema, Ergebnis und Mitantragsteller</p>
          <table>
            <thead><tr><th>Datum</th><th>Thema</th><th>Ergebnis</th><th>mit</th></tr></thead>
            <tbody>{d.latest.map((r, i) => (
              <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{fmtDate(sessions[r[0]].date)}</td><td className="note">{TOPICS[r[2]]}</td>
                <td>{OUTCOMES[r[3]]}</td>
                <td><div className="tags">{r[1].filter(q => q !== p).map(q => <PartyChip key={q} p={q} />)}</div></td></tr>
            ))}</tbody>
          </table>
          <h2 style={{ marginTop: 20 }}>Störfeuer</h2>
          <p className="sub">Prozedurale Ereignisse, die der Fraktion zugeordnet wurden</p>
          {d.di.length === 0 ? <p className="note">Keine zugeordneten Ereignisse.</p> : DISRUPT_TYPES.map((t, i) => d.disByType[i] ? (
            <div className="hbar wide" key={t}>
              <span className="note">{t}</span>
              <div className="track" style={{ width: `${(d.disByType[i] / maxDis) * 100}%` }}><div style={{ flex: 1, background: color }} /></div>
              <span className="note">{d.disByType[i]}</span>
            </div>) : null)}
        </div>
      </div>
    </>
  )
}

function YearBars({ data, k, color }: { data: Record<string, number>[]; k: string; color: string }) {
  return (
    <ResponsiveContainer width="100%" height={150}>
      <BarChart data={data} margin={{ left: -18, right: 4, top: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--chip)' }} />
        <Bar isAnimationActive={false} dataKey={k} fill={color} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}
