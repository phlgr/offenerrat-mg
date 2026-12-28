import { Link, useNavigate } from '@tanstack/react-router'
import { memo, useDeferredValue, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { TimeFilter } from '@/components/FilterBar'
import { PartyTopicTrends } from '@/components/Insights'
import {
  BarRow,
  Dot,
  Grid,
  Kpis,
  MemberLink,
  Note,
  PageHero,
  PartyChip,
  Section,
  Segmented,
  SourceLink,
  TopicBars,
  WortmeldungenHead,
} from '@/components/Shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DISRUPT_TYPES,
  OUTCOMES,
  OUTCOME_GROUPS,
  OUTCOME_GROUP_COLOR,
  PARTY_SLUGS,
  outcomeGroup,
  PARTIES,
  TOPICS,
  disrupt,
  members,
  motions,
  partyColor,
  partyWps,
  sessions,
  silentWps,
  speech,
  WP_SPAN,
} from '@/data'
import { inRange, type TimeRange } from '@/filters'
import { useDashboardFilters } from '@/hooks/dashboard'
import { useHydrated, useUrlSearch } from '@/hooks/hydrated'
import { cn, edgeOf } from '@/lib/utils'
import { fmtDate, fmtPct, focusTopic, nf, pf, spanLabel, topicCounts, yearSpan } from '@/stats'
import { axis, labels, yearLabel } from '@/ui'

function partyStats(p: number, range: TimeRange) {
  const sOk = sessions.map(s => inRange(range, s.date) && partyWps[p].has(s.wp))
  const allSp = speech.filter(r => sOk[r[0]])
  const sp = allSp.filter(r => members[r[1]].party === p)
  const allMo = motions.filter(r => sOk[r[0]])
  const mo = allMo.filter(r => r[1].includes(p))
  const di = disrupt.filter(r => sOk[r[0]] && r[3] === p)
  const span = yearSpan(sp.map(r => r[0]).concat(mo.map(r => r[0])))
  const years = span ? Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i) : []
  const perYear = new Map(years.map(y => [y, { year: y, Wortmeldungen: 0, Anträge: 0 }]))
  for (const [s] of sp) perYear.get(sessions[s].year)!.Wortmeldungen++
  for (const [s] of mo) perYear.get(sessions[s].year)!.Anträge++
  const partyCounts = topicCounts(sp)
  const byMember = new Map<number, typeof sp>()
  for (const r of sp) {
    const a = byMember.get(r[1]) ?? []
    a.push(r)
    byMember.set(r[1], a)
  }
  const dis = new Map<number, number>()
  for (const r of di) if (r[2] >= 0) dis.set(r[2], (dis.get(r[2]) ?? 0) + 1)
  const people = [...byMember.entries()]
    .map(([m, rows]) => ({
      m,
      n: rows.length,
      span: yearSpan(rows.map(r => r[0])),
      focus: focusTopic(topicCounts(rows), partyCounts),
      dis: dis.get(m) ?? 0,
      quiet: [] as string[],
    }))
    .sort((a, b) => b.n - a.n)
  const silent = members
    .map((mem, m) => ({
      m,
      n: 0,
      span: null,
      focus: null,
      dis: 0,
      quiet: mem.party === p ? silentWps[m].filter(w => WP_SPAN[w][0] <= range.to && WP_SPAN[w][1] >= range.from) : [],
    }))
    .filter(r => r.quiet.length > 0)
    .sort((a, b) => members[a.m].name.localeCompare(members[b.m].name, 'de'))
  const decided = mo.filter(r => r[3] <= 2)
  const outcome = new Map<string, number>()
  for (const r of mo) {
    const g = outcomeGroup(r[3])
    outcome.set(g, (outcome.get(g) ?? 0) + 1)
  }
  const partners = new Map<number, number>()
  for (const r of mo) for (const q of r[1]) if (q !== p) partners.set(q, (partners.get(q) ?? 0) + 1)
  const disByType = DISRUPT_TYPES.map((_, i) => di.filter(r => r[1] === i).length)
  return {
    sp,
    allSp,
    mo,
    di,
    span,
    perYear: [...perYear.values()],
    people,
    list: [...people, ...silent],
    partyCounts,
    allCounts: topicCounts(allSp),
    moCounts: topicCounts(mo),
    allMoCounts: topicCounts(allMo),
    shareOfCouncil: allSp.length ? sp.length / allSp.length : 0,
    rate: decided.length ? decided.filter(r => r[3] !== 2).length / decided.length : null,
    solo: mo.filter(r => r[1].length === 1).length,
    outcome,
    partners: [...partners.entries()].sort((a, b) => b[1] - a[1]),
    disByType,
    latest: [...mo].sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date)).slice(0, 12),
  }
}

export function PartyPage({ p }: { p: number }) {
  const [f, setF] = useDashboardFilters()
  const color = partyColor(p)
  const fewest = useDeferredValue(useUrlSearch('/fraktion/$slug').sortierung === 'wenigste')
  const shown = useDeferredValue(f)

  const d = useMemo(() => partyStats(p, shown), [p, shown])

  return (
    <>
      <PageHero
        eyebrow="Fraktion"
        title={
          <>
            <Dot color={color} className="size-4 rounded" />
            {PARTIES[p]}
          </>
        }
        aside={
          <TimeFilter
            value={f}
            onChange={r => setF({ ...f, ...r })}
            seated={w => partyWps[p].has(w)}
            who={PARTIES[p]}
          />
        }
      >
        <p className="text-sm text-muted-foreground">Aktiv in den Protokollen: {spanLabel(d.span)}</p>
      </PageHero>

      <Details p={p} d={d} fewest={fewest} />
    </>
  )
}

// memoized, so that a click on a filter repaints at once and the tables and charts follow in a deferred render
const Details = memo(function Details({
  p,
  d,
  fewest,
}: {
  p: number
  d: ReturnType<typeof partyStats>
  fewest: boolean
}) {
  const [metric, setMetric] = useState<'speech' | 'motions'>('speech')
  const color = partyColor(p)
  const hydrated = useHydrated()
  const navigate = useNavigate({ from: '/fraktion/$slug' })
  const toggleSort = () =>
    void navigate({
      search: prev => ({ ...prev, sortierung: fewest ? undefined : 'wenigste' }),
      replace: true,
      resetScroll: false,
    })
  const list = fewest ? [...d.list].reverse() : d.list
  const maxPartner = Math.max(1, ...d.partners.map(x => x[1]))
  const maxDis = Math.max(1, ...d.disByType)
  const outcomeTotal = [...d.outcome.values()].reduce((a, b) => a + b, 0)

  return (
    <>
      <Kpis
        items={[
          [nf.format(d.sp.length), 'Wortmeldungen'],
          [fmtPct(d.shareOfCouncil), 'aller Wortmeldungen in Rat und Ausschüssen'],
          [nf.format(d.people.length), 'Mitglieder mit Wortmeldung'],
          [nf.format(d.mo.length), `Anträge (${d.solo} allein)`],
          [d.rate === null ? '–' : fmtPct(d.rate), 'Anträge angenommen (von entschiedenen)'],
          [nf.format(d.di.length), 'Störfeuer-Ereignisse'],
        ]}
      />

      <Grid>
        <Section
          title="Themen"
          description="Themenmix der Fraktion, verglichen mit allen Fraktionen im selben Zeitraum"
          action={
            <Segmented
              label="Grundlage"
              value={metric}
              onChange={setMetric}
              options={[
                ['speech', 'Wortmeldungen'],
                ['motions', 'Anträge'],
              ]}
            />
          }
        >
          {metric === 'speech' ? (
            <TopicBars counts={d.partyCounts} base={d.allCounts} refLabel="alle Fraktionen" color={color} />
          ) : (
            <TopicBars counts={d.moCounts} base={d.allMoCounts} refLabel="alle Anträge" color={color} what="Anträgen" />
          )}
        </Section>
        <Section
          title="Aktivität pro Jahr"
          description="Beratungspunkte mit Wortmeldung eines Fraktionsmitglieds; eigene und gemeinsame Anträge"
        >
          <p className="mb-1 text-xs font-medium">Wortmeldungen</p>
          <YearBars data={d.perYear} k="Wortmeldungen" color={color} />
          <p className="mt-4 mb-1 text-xs font-medium">Anträge</p>
          <YearBars data={d.perYear} k="Anträge" color={color} />
        </Section>
      </Grid>

      <PartyTopicTrends own={d.sp} all={d.allSp} color={color} name={PARTIES[p]} />

      <Section
        title="Mitglieder"
        description={`Alle Mitglieder mit erfasster Wortmeldung für die Fraktion ${PARTIES[p]} in Rat oder Ausschüssen, danach Ratsmitglieder ohne erfasste Wortmeldung (sB: sachkundige Bürgerin oder sachkundiger Bürger). Schwerpunkt = Thema, das bei der Person deutlich häufiger vorkommt als in der Fraktion. Klick öffnet das Profil`}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <WortmeldungenHead fewest={fewest} onToggle={toggleSort} />
              <TableHead className="hidden text-right sm:table-cell" title={`Anteil an den Wortmeldungen der Fraktion`}>
                Anteil
              </TableHead>
              <TableHead className="hidden sm:table-cell">Schwerpunkt</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Störfeuer</TableHead>
              <TableHead className="hidden sm:table-cell">aktiv</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map(r => (
              <TableRow key={r.m}>
                <TableCell className="whitespace-normal">
                  <MemberLink m={r.m} party={false} dot={false} />
                </TableCell>
                <TableCell className={cn('text-right tabular-nums', r.n === 0 && 'text-muted-foreground')}>
                  {nf.format(r.n)}
                </TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {d.sp.length ? pf.format(r.n / d.sp.length) : '–'}
                </TableCell>
                <TableCell className="hidden whitespace-normal text-muted-foreground sm:table-cell">
                  {r.focus === null ? '–' : TOPICS[r.focus]}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.dis || ''}</TableCell>
                <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                  {r.quiet.length ? `WP ${r.quiet.join(', ')}` : spanLabel(r.span)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <Grid>
        <div className="flex flex-col gap-4">
          <Section
            title="Anträge"
            description={`Ergebnis der ${nf.format(outcomeTotal)} Anträge, an denen die Fraktion ${PARTIES[p]} beteiligt war`}
          >
            <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-sm">
              {OUTCOME_GROUPS.map(g =>
                d.outcome.get(g) ? (
                  <div
                    key={g}
                    style={{ flex: d.outcome.get(g), background: OUTCOME_GROUP_COLOR[g] }}
                    title={`${g}: ${d.outcome.get(g)}`}
                  />
                ) : null,
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {OUTCOME_GROUPS.map(g => (
                <span key={g} className="inline-flex items-center gap-1.5">
                  <Dot color={OUTCOME_GROUP_COLOR[g]} />
                  {g} <b className="font-medium text-foreground tabular-nums">{d.outcome.get(g) ?? 0}</b>
                </span>
              ))}
            </div>
          </Section>
          <Section
            title="Gemeinsame Anträge mit"
            description="Wie oft die Fraktion zusammen mit einer anderen einen Antrag gestellt hat"
          >
            {d.partners.length === 0 ? (
              <Note>Keine gemeinsamen Anträge.</Note>
            ) : (
              <div className="flex flex-col gap-2">
                {d.partners.map(([q, n]) => (
                  <BarRow key={q} label={<PartyChip p={q} />} value={n} share={n / maxPartner} color={partyColor(q)} />
                ))}
              </div>
            )}
          </Section>
          <Section
            title="Störfeuer"
            description="Geschäftsordnungsanträge, persönliche Erklärungen, Zwischen- und Ordnungsrufe von Mitgliedern der Fraktion"
          >
            {d.di.length === 0 ? (
              <Note>Keine zugeordneten Ereignisse.</Note>
            ) : (
              <div className="flex flex-col gap-2">
                {DISRUPT_TYPES.map((t, i) =>
                  d.disByType[i] ? (
                    <BarRow key={t} label={t} value={d.disByType[i]} share={d.disByType[i] / maxDis} color={color} />
                  ) : null,
                )}
              </div>
            )}
          </Section>
        </div>
        <Section
          title="Letzte Anträge"
          description="Datum, Thema, Ergebnis und Mitantragsteller"
          action={
            <Button asChild variant="outline" size="sm">
              {/* the filter goes on after hydration: the prerender crawler appends a slash to query strings, and
                  with the filters retained on every link the URLs would grow without end */}
              <Link to="/antraege/" search={prev => (hydrated ? { ...prev, fraktion: PARTY_SLUGS[p] } : prev)}>
                Alle Anträge mit Titel
              </Link>
            </Button>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Thema</TableHead>
                <TableHead>Ergebnis</TableHead>
                <TableHead className="hidden sm:table-cell">mit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.latest.map((r, i) => (
                <TableRow key={i}>
                  <TableCell className="tabular-nums">
                    <SourceLink s={r[0]}>{fmtDate(sessions[r[0]].date)}</SourceLink>
                  </TableCell>
                  <TableCell className="wrap-anywhere hyphens-auto whitespace-normal text-muted-foreground">
                    {TOPICS[r[2]]}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="h-auto font-normal whitespace-normal">
                      <Dot color={OUTCOME_GROUP_COLOR[outcomeGroup(r[3])]} className="size-2" />
                      {OUTCOMES[r[3]]}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {r[1]
                        .filter(q => q !== p)
                        .map(q => (
                          <PartyChip key={q} p={q} />
                        ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </Grid>
    </>
  )
})

function YearBars({ data, k, color }: { data: Record<string, number>[]; k: string; color: string }) {
  return (
    <ChartContainer config={labels([k])} className="aspect-auto h-[160px] w-full">
      <BarChart data={data} margin={{ left: 0, right: 4, top: 4 }}>
        <CartesianGrid {...axis.grid} />
        <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
        <YAxis {...axis.y} allowDecimals={false} />
        <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent labelFormatter={yearLabel} />} />
        <Bar isAnimationActive={false} dataKey={k} fill={color} stroke={edgeOf(color)} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  )
}
