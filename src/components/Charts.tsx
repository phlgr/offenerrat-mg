import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { DISRUPT_TYPES, MAIN_PARTIES, OUTCOMES, PARTIES, TOPICS, members, partyColor, sessions } from '../data'
import type { Filtered, Filters } from '../filters'
import { memberHref, tooltipStyle } from '../ui'

const fmtPct = (x: number) => `${Math.round(x * 100)} %`

export function Legend({ items }: { items: [string, string][] }) {
  return <div className="legend">{items.map(([n, c]) => <span key={n}><i style={{ background: c }} />{n}</span>)}</div>
}
const partyLegend = MAIN_PARTIES.map(p => [PARTIES[p], partyColor(p)] as [string, string])

/** Speech contributions per year, stacked by party */
export function SpeechTimeline({ d }: { d: Filtered }) {
  const data = useMemo(() => {
    const years = [...new Set(d.ses.map(s => s.year))].sort()
    const rows = new Map(years.map(y => [y, { year: y } as Record<string, number>]))
    for (const [s, m] of d.sp) {
      const r = rows.get(sessions[s].year)!; const k = PARTIES[Math.min(members[m].party, 7)]
      r[k] = (r[k] ?? 0) + 1
    }
    return [...rows.values()]
  }, [d])
  return (
    <div className="card">
      <h2>Wortmeldungen im Zeitverlauf</h2>
      <p className="sub">Zahl der Beratungspunkte, zu denen ein Mitglied der Fraktion gesprochen hat</p>
      <Legend items={partyLegend} />
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ left: -18, right: 4, top: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} interval="preserveStartEnd" />
          <YAxis tickLine={false} axisLine={false} />
          <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--chip)' }} />
          {MAIN_PARTIES.map((p, i) => (
            <Bar key={p} isAnimationActive={false} dataKey={PARTIES[p]} stackId="a" fill={partyColor(p)} stroke="var(--card)" strokeWidth={1}
              radius={i === MAIN_PARTIES.length - 1 ? [4, 4, 0, 0] : 0} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Party × topic heatmap: what share of a party's activity goes to each topic */
export function TopicProfile({ d, f, set }: { d: Filtered; f: Filters; set: (f: Filters) => void }) {
  const [metric, setMetric] = useState<'speech' | 'motions'>('speech')
  const [hideProc, setHideProc] = useState(true)
  const topicIdx = TOPICS.map((_, i) => i).filter(i => !(hideProc && (TOPICS[i] === 'Sonstiges' || TOPICS[i].startsWith('Rat,'))))
  const { mat, tot } = useMemo(() => {
    const mat = MAIN_PARTIES.map(() => TOPICS.map(() => 0))
    if (metric === 'speech') for (const [, m, t] of d.sp) { const p = members[m].party; if (p <= 6) mat[p][t]++ }
    else for (const [, ps, t] of d.mo) for (const p of ps) if (p <= 6) mat[p][t]++
    const tot = mat.map(r => topicIdx.reduce((a, i) => a + r[i], 0))
    return { mat, tot }
  }, [d, metric, hideProc]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = MAIN_PARTIES.filter(p => tot[p] >= 5)
  // over-representation vs. council average → highlight focus topics
  const avg = topicIdx.map(i => rows.reduce((a, p) => a + mat[p][i], 0) / Math.max(1, rows.reduce((a, p) => a + tot[p], 0)))
  return (
    <div className="card">
      <h2>Welche Fraktion setzt auf welches Thema?</h2>
      <p className="sub">Anteil am Themenmix der Fraktion. Fett markiert: Thema liegt deutlich über dem Ratsdurchschnitt (×1,3). Klick filtert.</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <div className="seg">
          <button aria-pressed={metric === 'speech'} onClick={() => setMetric('speech')}>Wortmeldungen</button>
          <button aria-pressed={metric === 'motions'} onClick={() => setMetric('motions')}>Anträge</button>
        </div>
        <div className="seg">
          <button aria-pressed={hideProc} onClick={() => setHideProc(!hideProc)}>Formalia ausblenden</button>
        </div>
      </div>
      {rows.length === 0 ? <p className="note">Zu wenige Daten für die aktuelle Auswahl.</p> : (
        <div className="heat" style={{ gridTemplateColumns: `80px repeat(${topicIdx.length}, minmax(34px, 1fr))` }}>
          <div />
          {topicIdx.map(i => <div key={i} className="colh" title={TOPICS[i]} onClick={() => set({ ...f, topic: f.topic === i ? null : i })}
            style={{ fontWeight: f.topic === i ? 700 : 400 }}>{TOPICS[i]}</div>)}
          {rows.map(p => [
            <div key={'h' + p} className="rowh" style={{ cursor: 'pointer' }} onClick={() => set({ ...f, parties: [p], member: null })}>
              <i style={{ width: 9, height: 9, borderRadius: 3, background: partyColor(p) }} />{PARTIES[p]}
            </div>,
            ...topicIdx.map((i, j) => {
              const share = mat[p][i] / Math.max(1, tot[p]); const focus = avg[j] > 0 && share / avg[j] >= 1.3 && mat[p][i] >= 3
              const k = Math.min(1, Math.sqrt(share / 0.3))
              return <div key={p + '-' + i} className="cell" onClick={() => set({ ...f, topic: i })}
                title={`${PARTIES[p]} · ${TOPICS[i]}: ${mat[p][i]} (${fmtPct(share)}; Rat gesamt ${fmtPct(avg[j])})`}
                style={{ background: `color-mix(in oklab, var(--seq1) ${Math.round(k * 100)}%, var(--seq0))`, color: k > 0.55 ? '#fff' : 'var(--fg)', fontWeight: focus ? 700 : 400, outline: focus ? '2px solid var(--fg)' : 'none', outlineOffset: -2 }}>
                {Math.round(share * 100)}
              </div>
            }),
          ])}
        </div>
      )}
      <p className="note" style={{ marginTop: 8 }}>Werte in %. Themen werden per Stichwort aus dem Beratungspunkt zugeordnet.</p>
    </div>
  )
}

/** Procedural "disruption" indicators per party */
export function Disruptions({ d, set, f }: { d: Filtered; f: Filters; set: (f: Filters) => void }) {
  const byParty = useMemo(() => {
    const m = MAIN_PARTIES.map(() => DISRUPT_TYPES.map(() => 0))
    for (const [, ty, , p] of d.di) if (p >= 0 && p <= 6) m[p][ty]++
    return m
  }, [d])
  const attributed = d.di.filter(r => r[3] >= 0)
  const max = Math.max(1, ...byParty.map(r => r.reduce((a, b) => a + b, 0)))
  const colors = ['var(--o0)', 'var(--o1)', 'var(--o2)', 'var(--p5)', 'var(--p0)']
  const rows = MAIN_PARTIES.filter(p => byParty[p].some(Boolean)).sort((a, b) => byParty[b].reduce((x, y) => x + y, 0) - byParty[a].reduce((x, y) => x + y, 0))
  return (
    <div className="card">
      <h2>Zwischenrufe &amp; Störfeuer</h2>
      <p className="sub">Geschäftsordnungsanträge, Anträge auf getrennte/geheime Abstimmung, persönliche Erklärungen, Zwischen- und Ordnungsrufe</p>
      <div className="callout">Die Niederschriften sind <b>Ergebnisprotokolle</b>, keine Wortprotokolle. Zwischenrufe tauchen nur in {d.di.filter(r => r[1] === 3).length} Fällen auf, meist in wörtlich protokollierten Haushaltsreden. Aussagekräftiger sind Geschäftsordnungsanträge. {d.di.length - attributed.length} von {d.di.length} Ereignissen ließen sich keiner Fraktion zuordnen.</div>
      <Legend items={DISRUPT_TYPES.map((t, i) => [t, colors[i]])} />
      {rows.map(p => {
        const r = byParty[p]; const sum = r.reduce((a, b) => a + b, 0)
        return (
          <div className="hbar" key={p} style={{ cursor: 'pointer' }} onClick={() => set({ ...f, parties: [p], member: null })}>
            <span className="pchip"><i style={{ background: partyColor(p) }} />{PARTIES[p]}</span>
            <div className="track" style={{ width: `${(sum / max) * 100}%` }}>
              {r.map((v, i) => v ? <div key={i} title={`${DISRUPT_TYPES[i]}: ${v}`} style={{ flex: v, background: colors[i] }} /> : null)}
            </div>
            <span className="note">{sum} Ereignisse</span>
          </div>
        )
      })}
      {attributed.length > 0 && (
        <details style={{ marginTop: 10 }}>
          <summary className="note" style={{ cursor: 'pointer' }}>Einzelne Ereignisse anzeigen ({attributed.length})</summary>
          <table style={{ marginTop: 6 }}>
            <thead><tr><th>Datum</th><th>Wer</th><th>Was</th><th>Thema</th></tr></thead>
            <tbody>
              {attributed.slice().sort((a, b) => b[0] - a[0] || 0).sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date)).slice(0, 60).map((r, i) => (
                <tr key={i}><td>{sessions[r[0]].date.split('-').reverse().join('.')}</td>
                  <td><span className="pchip"><i style={{ background: partyColor(r[3]) }} />{r[2] >= 0 ? members[r[2]].name : PARTIES[r[3]]}</span></td>
                  <td>{DISRUPT_TYPES[r[1]]}</td><td className="note">{TOPICS[r[4]]}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}

/** Vote outcome shares per year (100 % stacked) */
export function VoteOutcomes({ d }: { d: Filtered }) {
  const cls = ['Einstimmig', 'Mehrheitlich', 'Abgelehnt', 'Sonstiges']
  const data = useMemo(() => {
    const rows = new Map<number, Record<string, number>>()
    for (const [s, o] of d.vo) {
      const y = sessions[s].year; const r = rows.get(y) ?? { year: y }; rows.set(y, r)
      const k = o <= 2 ? OUTCOMES[o] : 'Sonstiges'; r[k] = (r[k] ?? 0) + 1
    }
    return [...rows.values()].sort((a, b) => a.year - b.year)
  }, [d])
  return (
    <div className="card">
      <h2>Wie einig ist der Rat?</h2>
      <p className="sub">Abstimmungsergebnisse je Jahr, Anteile. „Sonstiges“: Kenntnisnahmen, Wahlen, Vertagungen</p>
      <Legend items={cls.map((c, i) => [c, `var(--o${i})`])} />
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} stackOffset="expand" margin={{ left: -12, right: 4, top: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} interval="preserveStartEnd" />
          <YAxis tickFormatter={v => `${Math.round(v * 100)}%`} tickLine={false} axisLine={false} />
          <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--chip)' }} />
          {cls.map((c, i) => <Bar key={c} isAnimationActive={false} dataKey={c} stackId="v" fill={`var(--o${i})`} stroke="var(--card)" strokeWidth={1} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Motions per party and their success rate */
export function MotionSuccess({ d }: { d: Filtered }) {
  const stats = MAIN_PARTIES.map(p => {
    const mine = d.mo.filter(m => m[1].includes(p))
    const decided = mine.filter(m => m[3] <= 2)
    const ok = decided.filter(m => m[3] !== 2).length
    const solo = decided.filter(m => m[1].length === 1)
    return { p, n: mine.length, dec: decided.length, rate: decided.length ? ok / decided.length : 0, solo: solo.length, soloRate: solo.length ? solo.filter(m => m[3] !== 2).length / solo.length : 0 }
  }).filter(s => s.n > 0).sort((a, b) => b.rate - a.rate)
  const maxN = Math.max(1, ...stats.map(s => s.n))
  return (
    <div className="card">
      <h2>Anträge &amp; Erfolgsquote</h2>
      <p className="sub">Gemeinsame Anträge zählen für jede beteiligte Fraktion. Quote = angenommen / entschieden</p>
      <table>
        <thead><tr><th>Fraktion</th><th>Anträge</th><th className="num">angenommen</th><th className="num">allein</th></tr></thead>
        <tbody>{stats.map(s => (
          <tr key={s.p}>
            <td><span className="pchip"><i style={{ background: partyColor(s.p) }} />{PARTIES[s.p]}</span></td>
            <td style={{ width: '40%' }}><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ height: 10, width: `${(s.n / maxN) * 100}%`, minWidth: 3, borderRadius: 4, background: partyColor(s.p) }} /><span className="note">{s.n}</span></div></td>
            <td className="num"><b>{s.dec ? fmtPct(s.rate) : '–'}</b></td>
            <td className="num note">{s.solo ? `${fmtPct(s.soloRate)} (n=${s.solo})` : '–'}</td>
          </tr>))}
        </tbody>
      </table>
    </div>
  )
}

/** Most active members; click selects member filter */
export function MemberTable({ d, f, set }: { d: Filtered; f: Filters; set: (f: Filters) => void }) {
  const rows = useMemo(() => {
    const m = new Map<number, { n: number; topics: number[]; years: Set<number> }>()
    for (const [s, mm, t] of d.sp) {
      const r = m.get(mm) ?? { n: 0, topics: TOPICS.map(() => 0), years: new Set<number>() }; m.set(mm, r)
      r.n++; r.topics[t]++; r.years.add(sessions[s].year)
    }
    const dis = new Map<number, number>(); for (const r of d.di) if (r[2] >= 0) dis.set(r[2], (dis.get(r[2]) ?? 0) + 1)
    // focus topic = most over-represented vs. the whole selection (lift), ignoring procedural topics
    const substantive = (i: number) => !TOPICS[i].startsWith('Rat,') && TOPICS[i] !== 'Sonstiges'
    const all = TOPICS.map(() => 0); for (const [, , t] of d.sp) all[t]++
    const allSum = all.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0) || 1
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 15).map(([mm, r]) => {
      const sum = r.topics.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0) || 1
      const ord = r.topics.map((v, i) => [v, i, (v / sum) / ((all[i] || 1) / allSum)])
        .filter(([v, i]) => substantive(i) && v >= 3).sort((a, b) => b[2] - a[2])
      const ys = [...r.years].sort()
      return { mm, n: r.n, top: ord[0] ? TOPICS[ord[0][1]] : '–', span: ys.length ? `${ys[0]}–${ys[ys.length - 1]}` : '', dis: dis.get(mm) ?? 0 }
    })
  }, [d])
  return (
    <div className="card">
      <h2>Aktivste Ratsmitglieder</h2>
      <p className="sub">Nach Wortmeldungen. Schwerpunkt = Thema, das bei der Person überdurchschnittlich oft vorkommt. Klick wählt das Mitglied aus</p>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead><tr><th>#</th><th>Name</th><th className="num">Wortmeldungen</th><th>Schwerpunkt</th><th className="num">Störfeuer</th><th>aktiv</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.mm} className="click" onClick={() => set({ ...f, member: f.member === r.mm ? null : r.mm })}
              style={{ fontWeight: f.member === r.mm ? 600 : 400 }}>
              <td className="note">{i + 1}</td>
              <td><span className="pchip"><i style={{ background: partyColor(members[r.mm].party) }} />{members[r.mm].name} <span className="note">{PARTIES[members[r.mm].party]}</span></span>
                <a className="rowlink" href={memberHref(r.mm)} onClick={e => e.stopPropagation()} title="Profilseite">Profil →</a></td>
              <td className="num">{r.n}</td><td className="note">{r.top}</td><td className="num">{r.dis || ''}</td><td className="note">{r.span}</td>
            </tr>))}
          </tbody>
        </table>
      </div>
      <p className="note">Mitglieder werden über die Anwesenheitslisten der Protokolle erkannt, Gleichnamige bleiben getrennt. <a href="#/mitglieder">Alle Mitglieder &amp; Fraktionen →</a></p>
    </div>
  )
}

/** Session duration scatter */
export function Durations({ d }: { d: Filtered }) {
  const data = d.ses.filter(s => s.dur).map(s => ({ t: new Date(s.date).getTime(), h: +(s.dur! / 60).toFixed(2), date: s.date.split('-').reverse().join('.') }))
  return (
    <div className="card">
      <h2>Sitzungsdauer</h2>
      <p className="sub">Jede Ratssitzung ein Punkt, in Stunden</p>
      <ResponsiveContainer width="100%" height={240}>
        <ScatterChart margin={{ left: -18, right: 8, top: 4 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={t => String(new Date(t).getFullYear())} tickLine={false} axisLine={{ stroke: 'var(--axis)' }} />
          <YAxis dataKey="h" unit=" h" tickLine={false} axisLine={false} />
          <ZAxis range={[60, 60]} />
          <Tooltip {...tooltipStyle} cursor={false} content={({ payload }) => payload?.[0] ? (
            <div className="recharts-default-tooltip" style={{ padding: '6px 9px' }}><b>{payload[0].payload.date}</b><br />{Math.floor(payload[0].payload.h)} h {Math.round((payload[0].payload.h % 1) * 60)} min</div>) : null} />
          <Scatter isAnimationActive={false} data={data} fill="var(--o0)" stroke="var(--card)" strokeWidth={1.5} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}
