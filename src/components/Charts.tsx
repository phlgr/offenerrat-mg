import { Link } from '@tanstack/react-router'
import { ArrowUpRight, ChevronDown, Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from 'recharts'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DISRUPT_TYPES,
  GENDERS,
  GENDER_LABEL,
  MAIN_PARTIES,
  OUTCOMES,
  PARTIES,
  TOPICS,
  genderColor,
  members,
  partyColor,
  personOf,
  sessions,
} from '@/data'
import type { Filtered, Filters } from '@/filters'
import { cn } from '@/lib/utils'
import { fmtDate, fmtPct, nf } from '@/stats'
import { axis, memberLink } from '@/ui'

import { BarRow, Dot, Legend, Note, Section, Segmented, SourceLink } from './Shared'

type SetF = (f: Filters) => void
const toggleTopic = (f: Filters, t: number): Filters => ({
  ...f,
  topics: f.topics.includes(t) ? f.topics.filter(x => x !== t) : [...f.topics, t],
})
const partyLegend = MAIN_PARTIES.map(p => [PARTIES[p], partyColor(p)] as [string, string])
const labels = (keys: string[]): ChartConfig => Object.fromEntries(keys.map(k => [k, { label: k }]))
const yearLabel = (_: unknown, p: readonly { payload?: { year?: number } }[]) => p[0]?.payload?.year
const partyConfig = labels(MAIN_PARTIES.map(p => PARTIES[p]))

/** Speech contributions per year, stacked by party */
export function SpeechTimeline({ d }: { d: Filtered }) {
  const data = useMemo(() => {
    const years = [...new Set(d.ses.map(s => s.year))].sort((a, b) => a - b)
    const rows = new Map<number, Record<string, number>>(years.map(y => [y, { year: y }]))
    for (const [s, m] of d.sp) {
      const r = rows.get(sessions[s].year)!
      const k = PARTIES[Math.min(members[m].party, 7)]
      r[k] = (r[k] ?? 0) + 1
    }
    return [...rows.values()]
  }, [d])
  return (
    <Section
      title="Wortmeldungen im Zeitverlauf"
      description="Zahl der Beratungspunkte, zu denen ein Mitglied der Fraktion gesprochen hat"
    >
      <Legend items={partyLegend} />
      <ChartContainer config={partyConfig} className="aspect-auto h-[260px] w-full">
        <BarChart data={data} margin={{ left: 0, right: 4, top: 4 }}>
          <CartesianGrid {...axis.grid} />
          <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
          <YAxis {...axis.y} />
          <ChartTooltip
            cursor={{ fill: 'var(--muted)' }}
            content={<ChartTooltipContent labelFormatter={yearLabel} />}
          />
          {MAIN_PARTIES.map((p, i) => (
            <Bar
              key={p}
              isAnimationActive={false}
              dataKey={PARTIES[p]}
              stackId="a"
              fill={partyColor(p)}
              stroke="var(--card)"
              strokeWidth={1}
              radius={i === MAIN_PARTIES.length - 1 ? [4, 4, 0, 0] : 0}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </Section>
  )
}

/** Party × topic heatmap: what share of a party's activity goes to each topic */
export function TopicProfile({ d, f, set }: { d: Filtered; f: Filters; set: SetF }) {
  const [metric, setMetric] = useState<'speech' | 'motions'>('speech')
  const [scope, setScope] = useState<'content' | 'all'>('content')
  const hideProc = scope === 'content'
  const topicIdx = useMemo(
    () =>
      TOPICS.map((_, i) => i).filter(i => !(hideProc && (TOPICS[i] === 'Sonstiges' || TOPICS[i].startsWith('Rat,')))),
    [hideProc],
  )
  const { mat, tot } = useMemo(() => {
    const counts = MAIN_PARTIES.map(() => TOPICS.map(() => 0))
    if (metric === 'speech')
      for (const [, m, t] of d.sp) {
        const p = members[m].party
        if (p <= 6) counts[p][t]++
      }
    else for (const [, ps, t] of d.mo) for (const p of ps) if (p <= 6) counts[p][t]++
    return { mat: counts, tot: counts.map(r => topicIdx.reduce((a, i) => a + r[i], 0)) }
  }, [d, metric, topicIdx])
  const rows = MAIN_PARTIES.filter(p => tot[p] >= 5)
  // over-representation vs. council average → highlight focus topics
  const avg = topicIdx.map(
    i =>
      rows.reduce((a, p) => a + mat[p][i], 0) /
      Math.max(
        1,
        rows.reduce((a, p) => a + tot[p], 0),
      ),
  )
  return (
    <Section
      title="Welche Fraktion setzt auf welches Thema?"
      description="Anteil am Themenmix der Fraktion. Umrandet: Thema liegt deutlich über dem Ratsdurchschnitt (×1,3). Klick auf Thema oder Zelle schaltet den Themenfilter um."
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <Segmented
          label="Grundlage"
          value={metric}
          onChange={setMetric}
          options={[
            ['speech', 'Wortmeldungen'],
            ['motions', 'Anträge'],
          ]}
        />
        <Segmented
          label="Themen"
          value={scope}
          onChange={setScope}
          options={[
            ['content', 'Ohne Formalia'],
            ['all', 'Alle Themen'],
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <Note>Zu wenige Daten für die aktuelle Auswahl.</Note>
      ) : (
        <div className="overflow-x-auto">
          <div
            className="grid gap-0.5 text-[11px]"
            style={{ gridTemplateColumns: `5.5rem repeat(${topicIdx.length}, minmax(2.1rem, 1fr))` }}
          >
            <div />
            {topicIdx.map(i => (
              <button
                key={i}
                title={TOPICS[i]}
                onClick={() => set(toggleTopic(f, i))}
                aria-pressed={f.topics.includes(i)}
                className={cn(
                  'heat-colh h-32 py-1 text-left text-muted-foreground hover:text-foreground',
                  f.topics.includes(i) && 'font-bold text-foreground',
                )}
              >
                {TOPICS[i]}
              </button>
            ))}
            {rows.map(p => [
              <button
                key={'h' + p}
                className="flex items-center gap-1.5 pr-2 text-left text-xs whitespace-nowrap hover:underline"
                onClick={() => set({ ...f, parties: [p], member: null })}
              >
                <Dot color={partyColor(p)} />
                {PARTIES[p]}
              </button>,
              ...topicIdx.map((i, j) => {
                const share = mat[p][i] / Math.max(1, tot[p])
                const focus = avg[j] > 0 && share / avg[j] >= 1.3 && mat[p][i] >= 3
                const k = Math.min(1, Math.sqrt(share / 0.3))
                return (
                  <button
                    key={p + '-' + i}
                    onClick={() => set(toggleTopic(f, i))}
                    title={`${PARTIES[p]} · ${TOPICS[i]}: ${mat[p][i]} (${fmtPct(share)}; Rat gesamt ${fmtPct(avg[j])})`}
                    className={cn(
                      'flex h-7 items-center justify-center rounded tabular-nums transition-[filter] hover:brightness-95',
                      focus && 'font-bold ring-2 ring-foreground ring-inset',
                    )}
                    style={{
                      background: `color-mix(in oklab, var(--seq1) ${Math.round(k * 100)}%, var(--seq0))`,
                      color: k > 0.55 ? '#fff' : 'var(--foreground)',
                    }}
                  >
                    {Math.round(share * 100)}
                  </button>
                )
              }),
            ])}
          </div>
        </div>
      )}
      <Note className="mt-3">Werte in %. Themen werden per Stichwort aus dem Beratungspunkt zugeordnet.</Note>
    </Section>
  )
}

/** Procedural "disruption" indicators per party */
export function Disruptions({ d, set, f }: { d: Filtered; f: Filters; set: SetF }) {
  const byParty = useMemo(() => {
    const m = MAIN_PARTIES.map(() => DISRUPT_TYPES.map(() => 0))
    for (const [, ty, , p] of d.di) if (p >= 0 && p <= 6) m[p][ty]++
    return m
  }, [d])
  const attributed = d.di.filter(r => r[3] >= 0)
  const total = (p: number) => byParty[p].reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...MAIN_PARTIES.map(total))
  const colors = ['var(--o0)', 'var(--o1)', 'var(--o2)', 'var(--p5)', 'var(--p0)']
  const rows = MAIN_PARTIES.filter(p => total(p) > 0).sort((a, b) => total(b) - total(a))
  return (
    <Section
      title="Zwischenrufe & Störfeuer"
      description="Geschäftsordnungsanträge, Anträge auf getrennte/geheime Abstimmung, persönliche Erklärungen, Zwischen- und Ordnungsrufe"
    >
      <Alert className="mb-4 bg-muted/50">
        <Info />
        <AlertDescription className="text-xs">
          Die Niederschriften sind <b>Ergebnisprotokolle</b>, keine Wortprotokolle. Zwischenrufe tauchen nur in{' '}
          {d.di.filter(r => r[1] === 3).length} Fällen auf, meist in wörtlich protokollierten Haushaltsreden.
          Aussagekräftiger sind Geschäftsordnungsanträge. {d.di.length - attributed.length} von {d.di.length}{' '}
          Ereignissen ließen sich keiner Fraktion zuordnen.
        </AlertDescription>
      </Alert>
      <Legend items={DISRUPT_TYPES.map((t, i) => [t, colors[i]])} />
      <div className="flex flex-col gap-2">
        {rows.map(p => (
          <button
            key={p}
            className="rounded-md text-left hover:bg-muted/60"
            onClick={() => set({ ...f, parties: [p], member: null })}
          >
            <BarRow
              label={
                <span className="inline-flex items-center gap-1.5">
                  <Dot color={partyColor(p)} />
                  {PARTIES[p]}
                </span>
              }
              value={`${total(p)} Ereignisse`}
              share={total(p) / max}
            >
              {byParty[p].map((v, i) =>
                v ? (
                  <div
                    key={i}
                    title={`${DISRUPT_TYPES[i]}: ${v}`}
                    className="h-full rounded-sm"
                    style={{ flex: v, background: colors[i] }}
                  />
                ) : null,
              )}
            </BarRow>
          </button>
        ))}
      </div>
      {attributed.length > 0 && (
        <Collapsible className="mt-3">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="group -ml-2 text-muted-foreground">
              Einzelne Ereignisse anzeigen ({attributed.length})
              <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead>Wer</TableHead>
                  <TableHead>Was</TableHead>
                  <TableHead>Thema</TableHead>
                  <TableHead className="text-right">Quelle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attributed
                  .slice()
                  .sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date))
                  .slice(0, 60)
                  .map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className="tabular-nums">{fmtDate(sessions[r[0]].date)}</TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5">
                          <Dot color={partyColor(r[3])} className="size-2" />
                          {r[2] >= 0 ? members[r[2]].name : PARTIES[r[3]]}
                        </span>
                      </TableCell>
                      <TableCell>{DISRUPT_TYPES[r[1]]}</TableCell>
                      <TableCell className="text-muted-foreground">{TOPICS[r[4]]}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        <SourceLink s={r[0]} page={r[5]} />
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </CollapsibleContent>
        </Collapsible>
      )}
    </Section>
  )
}

type GenderMetric = 'speech' | 'people'
const genderLegend = GENDERS.map(g => [GENDER_LABEL[g], genderColor(g)] as [string, string])
const genderConfig = labels(GENDERS.map(g => GENDER_LABEL[g]))
const GENDER_METRICS: [GenderMetric, string][] = [
  ['speech', 'Wortmeldungen'],
  ['people', 'Aktive Personen'],
]

/** [men, women] per group key; 'people' counts each speaking person once per group. Uses spAll (ignores the gender filter). */
function countByGender(d: Filtered, metric: GenderMetric, key: (s: number, m: number) => number | null) {
  const out = new Map<number, [number, number]>()
  const seen = new Set<string>()
  for (const [s, m] of d.spAll) {
    const g = members[m].gender
    const k = key(s, m)
    if (g < 0 || k === null) continue
    if (metric === 'people') {
      const id = `${k}:${personOf[m]}`
      if (seen.has(id)) continue
      seen.add(id)
    }
    const r = out.get(k) ?? [0, 0]
    r[g as 0 | 1]++
    out.set(k, r)
  }
  return out
}

/** Women/men share of speech contributions (or speaking people) per year */
export function GenderTimeline({ d, f, set }: { d: Filtered; f: Filters; set: SetF }) {
  const [metric, setMetric] = useState<GenderMetric>('speech')
  const data = useMemo(() => {
    const c = countByGender(d, metric, s => sessions[s].year)
    return [...c.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, [m, w]]) => ({ year, [GENDER_LABEL[1]]: w, [GENDER_LABEL[0]]: m }))
  }, [d, metric])
  const unknown = d.spAll.filter(([, m]) => members[m].gender < 0).length
  return (
    <Section
      title="Geschlechterverteilung im Zeitverlauf"
      description="Anteil von Frauen und Männern je Jahr, unabhängig vom Geschlechterfilter. Klick auf eine Gruppe filtert"
      action={<Segmented label="Kennzahl" value={metric} onChange={setMetric} options={GENDER_METRICS} />}
    >
      <Legend items={genderLegend} />
      {data.length === 0 ? (
        <Note>Keine Wortmeldungen in der aktuellen Auswahl.</Note>
      ) : (
        <ChartContainer config={genderConfig} className="aspect-auto h-[240px] w-full">
          <BarChart data={data} stackOffset="expand" margin={{ left: 0, right: 4, top: 4 }}>
            <CartesianGrid {...axis.grid} />
            <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
            <YAxis {...axis.y} tickFormatter={v => `${Math.round(v * 100)}%`} />
            <ChartTooltip
              cursor={{ fill: 'var(--muted)' }}
              content={<ChartTooltipContent labelFormatter={yearLabel} />}
            />
            {GENDERS.map(g => (
              <Bar
                key={g}
                isAnimationActive={false}
                dataKey={GENDER_LABEL[g]}
                stackId="g"
                fill={genderColor(g)}
                stroke="var(--card)"
                strokeWidth={1}
                fillOpacity={f.gender === null || f.gender === g ? 1 : 0.35}
                className="cursor-pointer"
                onClick={() => set({ ...f, gender: f.gender === g ? null : g, member: null })}
              />
            ))}
          </BarChart>
        </ChartContainer>
      )}
      {unknown > 0 && (
        <Note className="mt-2">{unknown} Wortmeldungen ohne erkennbares Geschlecht sind nicht enthalten.</Note>
      )}
    </Section>
  )
}

/** Women's share per Fraktion */
export function GenderByParty({ d, f, set }: { d: Filtered; f: Filters; set: SetF }) {
  const [metric, setMetric] = useState<GenderMetric>('speech')
  const rows = useMemo(() => {
    const c = countByGender(d, metric, (_, m) => (members[m].party <= 6 ? members[m].party : null))
    return [...c.entries()]
      .map(([p, [m, w]]) => ({ p, m, w, n: m + w, share: w / Math.max(1, m + w) }))
      .filter(r => r.n > 0)
      .sort((a, b) => b.share - a.share)
  }, [d, metric])
  const women = rows.reduce((a, r) => a + r.w, 0),
    total = rows.reduce((a, r) => a + r.n, 0)
  return (
    <Section
      title="Frauenanteil je Fraktion"
      description={
        metric === 'speech'
          ? 'Anteil der Wortmeldungen von Ratsfrauen. Klick auf eine Gruppe filtert'
          : 'Anteil der Frauen unter den Mitgliedern, die sich mindestens einmal zu Wort gemeldet haben. Klick auf eine Gruppe filtert'
      }
      action={<Segmented label="Kennzahl" value={metric} onChange={setMetric} options={GENDER_METRICS} />}
    >
      <Legend items={genderLegend} />
      {rows.length === 0 ? (
        <Note>Keine Wortmeldungen in der aktuellen Auswahl.</Note>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map(r => (
            <BarRow
              key={r.p}
              share={1}
              value={
                <>
                  <b className="text-foreground">{fmtPct(r.share)}</b> Frauen · n={r.n}
                </>
              }
              label={
                <button
                  className="inline-flex items-center gap-1.5 hover:underline"
                  onClick={() => set({ ...f, parties: [r.p], member: null })}
                >
                  <Dot color={partyColor(r.p)} />
                  {PARTIES[r.p]}
                </button>
              }
            >
              {GENDERS.map(g => {
                const v = g === 1 ? r.w : r.m
                return v ? (
                  <button
                    key={g}
                    title={`${PARTIES[r.p]} · ${GENDER_LABEL[g]}: ${v} (${fmtPct(v / r.n)})`}
                    aria-label={`${GENDER_LABEL[g]} filtern`}
                    className="h-full rounded-sm"
                    style={{
                      flex: v,
                      background: genderColor(g),
                      opacity: f.gender === null || f.gender === g ? 1 : 0.35,
                    }}
                    onClick={() => set({ ...f, gender: f.gender === g ? null : g, member: null })}
                  />
                ) : null
              })}
            </BarRow>
          ))}
        </div>
      )}
      {total > 0 && (
        <Note className="mt-3">
          Gesamt: {fmtPct(women / total)} Frauen ({nf.format(women)} von {nf.format(total)}{' '}
          {metric === 'speech' ? 'Wortmeldungen' : 'Personen je Fraktion'}).
        </Note>
      )}
    </Section>
  )
}

/** Vote outcome shares per year (100 % stacked) */
const VOTE_CLS = ['Einstimmig', 'Mehrheitlich', 'Abgelehnt', 'Sonstiges']
export function VoteOutcomes({ d }: { d: Filtered }) {
  const data = useMemo(() => {
    const rows = new Map<number, Record<string, number>>()
    for (const [s, o] of d.vo) {
      const y = sessions[s].year
      const r = rows.get(y) ?? { year: y }
      rows.set(y, r)
      const k = o <= 2 ? OUTCOMES[o] : 'Sonstiges'
      r[k] = (r[k] ?? 0) + 1
    }
    return [...rows.values()].sort((a, b) => a.year - b.year)
  }, [d])
  return (
    <Section
      title="Wie einig ist der Rat?"
      description="Abstimmungsergebnisse je Jahr, Anteile. „Sonstiges“: Kenntnisnahmen, Wahlen, Vertagungen"
    >
      <Legend items={VOTE_CLS.map((c, i) => [c, `var(--o${i})`])} />
      <ChartContainer config={labels(VOTE_CLS)} className="aspect-auto h-[240px] w-full">
        <BarChart data={data} stackOffset="expand" margin={{ left: 0, right: 4, top: 4 }}>
          <CartesianGrid {...axis.grid} />
          <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
          <YAxis {...axis.y} tickFormatter={v => `${Math.round(v * 100)}%`} />
          <ChartTooltip
            cursor={{ fill: 'var(--muted)' }}
            content={<ChartTooltipContent labelFormatter={yearLabel} />}
          />
          {VOTE_CLS.map((c, i) => (
            <Bar
              key={c}
              isAnimationActive={false}
              dataKey={c}
              stackId="v"
              fill={`var(--o${i})`}
              stroke="var(--card)"
              strokeWidth={1}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </Section>
  )
}

/** Motions per party and their success rate */
export function MotionSuccess({ d }: { d: Filtered }) {
  const stats = MAIN_PARTIES.map(p => {
    const mine = d.mo.filter(m => m[1].includes(p))
    const decided = mine.filter(m => m[3] <= 2)
    const ok = decided.filter(m => m[3] !== 2).length
    const solo = decided.filter(m => m[1].length === 1)
    return {
      p,
      n: mine.length,
      dec: decided.length,
      rate: decided.length ? ok / decided.length : 0,
      solo: solo.length,
      soloRate: solo.length ? solo.filter(m => m[3] !== 2).length / solo.length : 0,
    }
  })
    .filter(s => s.n > 0)
    .sort((a, b) => b.rate - a.rate)
  const maxN = Math.max(1, ...stats.map(s => s.n))
  return (
    <Section
      title="Anträge & Erfolgsquote"
      description="Gemeinsame Anträge zählen für jede beteiligte Fraktion. Quote = angenommen / entschieden"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fraktion</TableHead>
            <TableHead>Anträge</TableHead>
            <TableHead className="text-right">angenommen</TableHead>
            <TableHead className="text-right">allein</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {stats.map(s => (
            <TableRow key={s.p}>
              <TableCell>
                <span className="inline-flex items-center gap-1.5">
                  <Dot color={partyColor(s.p)} />
                  {PARTIES[s.p]}
                </span>
              </TableCell>
              <TableCell className="w-2/5">
                <div className="flex items-center gap-1.5">
                  <div
                    className="h-2.5 min-w-1 rounded-sm"
                    style={{ width: `${(s.n / maxN) * 100}%`, background: partyColor(s.p) }}
                  />
                  <span className="text-xs text-muted-foreground tabular-nums">{s.n}</span>
                </div>
              </TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{s.dec ? fmtPct(s.rate) : '–'}</TableCell>
              <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                {s.solo ? `${fmtPct(s.soloRate)} (n=${s.solo})` : '–'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  )
}

/** Most active members; click selects member filter */
export function MemberTable({ d, f, set }: { d: Filtered; f: Filters; set: SetF }) {
  const rows = useMemo(() => {
    const m = new Map<number, { n: number; topics: number[]; years: Set<number> }>()
    for (const [s, mm, t] of d.sp) {
      const r = m.get(mm) ?? { n: 0, topics: TOPICS.map(() => 0), years: new Set<number>() }
      m.set(mm, r)
      r.n++
      r.topics[t]++
      r.years.add(sessions[s].year)
    }
    const dis = new Map<number, number>()
    for (const r of d.di) if (r[2] >= 0) dis.set(r[2], (dis.get(r[2]) ?? 0) + 1)
    // focus topic = most over-represented vs. the whole selection (lift), ignoring procedural topics
    const substantive = (i: number) => !TOPICS[i].startsWith('Rat,') && TOPICS[i] !== 'Sonstiges'
    const all = TOPICS.map(() => 0)
    for (const [, , t] of d.sp) all[t]++
    const allSum = all.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0) || 1
    return [...m.entries()]
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 15)
      .map(([mm, r]) => {
        const sum = r.topics.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0) || 1
        const ord = r.topics
          .map((v, i) => [v, i, v / sum / ((all[i] || 1) / allSum)])
          .filter(([v, i]) => substantive(i) && v >= 3)
          .sort((a, b) => b[2] - a[2])
        const ys = [...r.years].sort((a, b) => a - b)
        return {
          mm,
          n: r.n,
          top: ord[0] ? TOPICS[ord[0][1]] : '–',
          span: ys.length ? `${ys[0]}–${ys[ys.length - 1]}` : '',
          dis: dis.get(mm) ?? 0,
        }
      })
  }, [d])
  return (
    <Section
      title="Aktivste Ratsmitglieder"
      description="Nach Wortmeldungen. Schwerpunkt = Thema, das bei der Person überdurchschnittlich oft vorkommt. Klick auf die Zeile wählt das Mitglied aus, der Pfeil öffnet das Profil"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>Name</TableHead>
            <TableHead className="text-right">Wortm.</TableHead>
            <TableHead>Schwerpunkt</TableHead>
            <TableHead className="text-right">Störf.</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow
              key={r.mm}
              className="cursor-pointer"
              data-state={f.member === r.mm ? 'selected' : undefined}
              onClick={() => set({ ...f, member: f.member === r.mm ? null : r.mm })}
            >
              <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
              <TableCell>
                <span className="inline-flex items-center gap-1.5" title={PARTIES[members[r.mm].party]}>
                  <Dot color={partyColor(members[r.mm].party)} className="size-2" />
                  <span className="font-medium">{members[r.mm].name}</span>
                  <Link
                    className="text-muted-foreground hover:text-foreground"
                    {...memberLink(r.mm)}
                    onClick={e => e.stopPropagation()}
                    title="Profilseite"
                    aria-label={`Profilseite ${members[r.mm].name}`}
                  >
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </span>
                <div className="pl-3.5 text-xs text-muted-foreground tabular-nums">
                  {PARTIES[members[r.mm].party]} · {r.span}
                </div>
              </TableCell>
              <TableCell className="text-right tabular-nums">{r.n}</TableCell>
              <TableCell className="min-w-32 whitespace-normal text-muted-foreground">{r.top}</TableCell>
              <TableCell className="text-right tabular-nums">{r.dis || ''}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Note className="mt-3">
        Mitglieder werden über die Anwesenheitslisten der Protokolle erkannt, Gleichnamige bleiben getrennt.{' '}
        <Link className="font-medium text-foreground underline-offset-4 hover:underline" to="/mitglieder">
          Alle Mitglieder &amp; Fraktionen →
        </Link>
      </Note>
    </Section>
  )
}

/** Session duration scatter */
export function Durations({ d }: { d: Filtered }) {
  const data = d.ses
    .filter(s => s.dur)
    .map(s => ({ t: new Date(s.date).getTime(), h: +(s.dur! / 60).toFixed(2), date: fmtDate(s.date) }))
  return (
    <Section title="Sitzungsdauer" description="Jede Ratssitzung ein Punkt, in Stunden">
      <ChartContainer config={{ h: { label: 'Dauer' } }} className="aspect-auto h-[240px] w-full">
        <ScatterChart margin={{ left: 0, right: 8, top: 4 }}>
          <CartesianGrid {...axis.grid} />
          <XAxis
            dataKey="t"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={t => String(new Date(t).getFullYear())}
            {...axis.x}
          />
          <YAxis dataKey="h" unit=" h" {...axis.y} />
          <ZAxis range={[60, 60]} />
          <ChartTooltip
            cursor={false}
            content={({ payload }) =>
              payload?.[0] ? (
                <div className="rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
                  <div className="font-medium">{payload[0].payload.date}</div>
                  <div className="text-muted-foreground">
                    {Math.floor(payload[0].payload.h)} h {Math.round((payload[0].payload.h % 1) * 60)} min
                  </div>
                </div>
              ) : null
            }
          />
          <Scatter isAnimationActive={false} data={data} fill="var(--o0)" stroke="var(--card)" strokeWidth={1.5} />
        </ScatterChart>
      </ChartContainer>
    </Section>
  )
}
