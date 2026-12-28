import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Fragment, useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { PartyBar } from '@/components/PartyBar'
import {
  Grid,
  Kpis,
  Legend,
  MemberLink,
  Note,
  PageHero,
  PartyChip,
  Section,
  SourceLink,
  TopicBars,
} from '@/components/Shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DISRUPT_TYPES,
  OTHER_PARTY,
  PARTIES,
  council,
  TOPICS,
  disrupt,
  gremiumOf,
  GREMIUM_NAMES,
  members,
  motionBy,
  motions,
  outcomeGroup,
  partyColor,
  people,
  personOf,
  sessions,
  silentWps,
  speech,
  type OutcomeGroup,
  type Person,
} from '@/data'
import { useHydrated } from '@/hooks/hydrated'
import {
  cosine,
  fmtDate,
  fmtLift,
  fmtMonth,
  fmtPct,
  nf,
  shares,
  spanLabel,
  substantiveTotal,
  topicCounts,
  yearSpan,
} from '@/stats'
import { axis, labels, yearLabel } from '@/ui'

const MIN_FOR_SIMILAR = 25
const speechCount = members.map(() => 0)
for (const [, m] of speech) speechCount[m]++
const mainId = (ids: number[]) => [...ids].sort((a, b) => speechCount[b] - speechCount[a])[0]
const profiles = (() => {
  const by = new Map<number, number[]>()
  for (const [, m, t] of speech) {
    const pi = personOf[m]
    const c = by.get(pi) ?? TOPICS.map(() => 0)
    c[t]++
    by.set(pi, c)
  }
  return [...by.entries()]
    .filter(([, c]) => substantiveTotal(c) >= MIN_FOR_SIMILAR)
    .map(([pi, c]) => ({ pi, vec: shares(c) }))
})()

function profile(person: Person) {
  const ids = person.ids
  const sp = speech.filter(r => ids.includes(r[1]))
  const di = disrupt.filter(r => ids.includes(r[2]))
  const led = motions.filter((_, i) => ids.includes(motionBy[i]))
  const counts = topicCounts(sp)
  const byParty = ids
    .map(id => {
      const mine = sp.filter(r => r[1] === id)
      const span = yearSpan(mine.map(r => r[0]))
      const inSpan = (s: number) => span !== null && sessions[s].year >= span[0] && sessions[s].year <= span[1]
      const p = members[id].party
      const cnt = new Map<number, number>()
      for (const [s, m] of speech) if (members[m].party === p && inSpan(s)) cnt.set(m, (cnt.get(m) ?? 0) + 1)
      const ranked = [...cnt.entries()].sort((a, b) => b[1] - a[1])
      const dates = mine.map(r => sessions[r[0]].date).sort()
      return {
        id,
        p,
        n: mine.length,
        span,
        first: dates[0],
        last: dates[dates.length - 1],
        rank: ranked.findIndex(([m]) => m === id) + 1,
        of: ranked.length,
      }
    })
    .sort((a, b) => (a.first ?? '').localeCompare(b.first ?? ''))
  const main = [...byParty].sort((a, b) => b.n - a.n)[0]
  const mainSpan = main.span
  const partyBase = topicCounts(
    speech.filter(
      ([s, m]) =>
        members[m].party === main.p &&
        mainSpan !== null &&
        sessions[s].year >= mainSpan[0] &&
        sessions[s].year <= mainSpan[1],
    ),
  )
  const span = yearSpan(sp.map(r => r[0]))
  const spokeIn = new Set(sp.map(r => r[0]))
  const byGremium = new Map<number, { n: number; ses: Set<number> }>()
  for (const [s] of sp) {
    const g = byGremium.get(sessions[s].gremium) ?? { n: 0, ses: new Set<number>() }
    g.n++
    g.ses.add(s)
    byGremium.set(sessions[s].gremium, g)
  }
  const gremien = [...byGremium.entries()].map(([g, v]) => ({ g, n: v.n, ses: v.ses.size })).sort((a, b) => b.n - a.n)
  const withMinutes = sessions.filter(
    s => s.hasMinutes && byGremium.has(s.gremium) && span && s.year >= span[0] && s.year <= span[1],
  ).length
  const years = span ? Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i) : []
  const rows = new Map<number, Record<string, number>>(years.map(y => [y, { year: y }]))
  for (const [s, m] of sp) {
    const r = rows.get(sessions[s].year)!
    const k = PARTIES[members[m].party]
    r[k] = (r[k] ?? 0) + 1
  }
  const recent = [...spokeIn]
    .sort((a, b) => sessions[b].date.localeCompare(sessions[a].date))
    .slice(0, 12)
    .map(s => {
      const pages = new Map<number, Set<number>>()
      for (const r of sp) if (r[0] === s) pages.set(r[2], (pages.get(r[2]) ?? new Set()).add(r[3]))
      return { s, topics: [...pages.entries()].map(([t, ps]) => ({ t, pages: [...ps].sort((a, b) => a - b) })) }
    })
  const me = people.indexOf(person)
  const mine = profiles.find(p => p.pi === me)
  const similar = mine
    ? profiles
        .filter(p => p.pi !== me)
        .map(p => ({ pi: p.pi, sim: cosine(mine.vec, p.vec) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, 5)
    : []
  return {
    sp,
    di,
    led,
    counts,
    byParty,
    main,
    partyBase,
    span,
    spokeIn,
    withMinutes,
    gremien,
    perYear: [...rows.values()],
    recent,
    similar,
  }
}

export function MemberPage({ person }: { person: Person }) {
  const ids = person.ids
  const d = useMemo(() => profile(person), [person])
  const seat = council.find(c => c.person !== null && people[c.person] === person)

  return (
    <>
      <PageHero eyebrow={members[ids[0]].sb ? 'Sachkundige Bürger*in' : 'Ratsmitglied'} title={person.name}>
        <div className="flex flex-wrap items-center gap-1.5">
          {d.byParty.map((b, i) => (
            <Fragment key={b.id}>
              {i > 0 && <ArrowRight className="size-3.5 text-muted-foreground" aria-label="dann" />}
              <PartyChip p={b.p}>
                {PARTIES[b.p]}{' '}
                <span className="text-muted-foreground">
                  {b.first ? `${fmtMonth(b.first)}–${fmtMonth(b.last)}` : `WP ${silentWps[b.id].join(', ')}`}
                </span>
              </PartyChip>
            </Fragment>
          ))}
          {d.byParty.length > 1 && (
            <span className="text-xs text-muted-foreground">Fraktion laut Protokoll, Zeitraum der Wortmeldungen</span>
          )}
        </div>
        {seat && (
          <Link
            to="/mitglieder/"
            className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground hover:text-foreground"
          >
            <span aria-hidden className="size-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            Sitzt im aktuellen Rat
            {seat.role !== 'Ratsmitglied' && <> als {seat.role}</>}
            {seat.party >= 0 && <> · {seat.party === OTHER_PARTY ? 'fraktionslos' : PARTIES[seat.party]}</>}
          </Link>
        )}
      </PageHero>

      {d.sp.length === 0 ? (
        <Section title="Keine Wortmeldung">
          <Note>
            In den ausgewerteten Niederschriften von Rat und Ausschüssen ist keine Wortmeldung von {person.name}{' '}
            verzeichnet. Als Ratsmitglied steht {person.name} auf den Anwesenheitslisten der Ratssitzungen in
            Wahlperiode {[...new Set(ids.flatMap(id => silentWps[id]))].join(', ')}.
          </Note>
        </Section>
      ) : (
        <Speaking person={person} d={d} />
      )}
    </>
  )
}

function Speaking({ person, d }: { person: Person; d: ReturnType<typeof profile> }) {
  const parties = [...new Set(d.byParty.map(b => b.p))]
  const color = partyColor(d.main.p)
  const substantiveN = substantiveTotal(d.counts)
  return (
    <>
      <Kpis
        items={[
          [nf.format(d.sp.length), 'Wortmeldungen'],
          [nf.format(d.spokeIn.size), 'Sitzungen mit Wortmeldung'],
          [
            d.withMinutes ? fmtPct(d.spokeIn.size / d.withMinutes) : '–',
            'der protokollierten Sitzungen der eigenen Gremien im aktiven Zeitraum',
          ],
          [
            d.main.rank ? `${d.main.rank}. von ${d.main.of}` : '–',
            `aktivste Person der ${PARTIES[d.main.p]} (${spanLabel(d.main.span)})`,
          ],
          [nf.format(d.di.length), 'Störfeuer-Ereignisse'],
          [spanLabel(d.span), 'aktiv (laut Protokollen)'],
        ]}
      />

      <Grid>
        <Section
          title="Themen"
          description={`${nf.format(substantiveN)} inhaltlich zugeordnete Wortmeldungen, verglichen mit der eigenen Fraktion im selben Zeitraum`}
        >
          <TopicBars counts={d.counts} base={d.partyBase} refLabel={`${PARTIES[d.main.p]} gesamt`} color={color} />
        </Section>
        <Section
          title="Wortmeldungen pro Jahr"
          description={`Zahl der Beratungspunkte, zu denen ${person.name} gesprochen hat`}
        >
          {parties.length > 1 && <Legend items={parties.map(p => [PARTIES[p], partyColor(p)])} />}
          <ChartContainer config={labels(parties.map(p => PARTIES[p]))} className="aspect-auto h-[240px] w-full">
            <BarChart data={d.perYear} margin={{ left: 0, right: 4, top: 4 }}>
              <CartesianGrid {...axis.grid} />
              <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
              <YAxis {...axis.y} allowDecimals={false} />
              <ChartTooltip
                cursor={{ fill: 'var(--muted)' }}
                content={<ChartTooltipContent labelFormatter={yearLabel} />}
              />
              {parties.map((p, i) => (
                <Bar
                  key={p}
                  isAnimationActive={false}
                  dataKey={PARTIES[p]}
                  stackId="a"
                  fill={partyColor(p)}
                  shape={PartyBar}
                  radius={i === parties.length - 1 ? [4, 4, 0, 0] : 0}
                />
              ))}
            </BarChart>
          </ChartContainer>
        </Section>
      </Grid>

      <Grid>
        <Section
          title="Zuletzt zu Wort gemeldet"
          description={`Die letzten ${d.recent.length} Sitzungen mit Wortmeldung und die Themen der Beratungspunkte`}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sitzung</TableHead>
                <TableHead className="whitespace-normal">Themen und Fundstellen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.recent.map(r => (
                <TableRow key={r.s}>
                  <TableCell className="align-top tabular-nums">
                    <SourceLink s={r.s}>{fmtDate(sessions[r.s].date)}</SourceLink>
                    <div className="max-w-40 text-xs whitespace-normal text-muted-foreground">{gremiumOf(r.s)}</div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {r.topics.map(({ t, pages }) => (
                        <span key={t} className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                          <Badge variant="secondary" className="h-auto font-normal whitespace-normal">
                            {TOPICS[t]}
                          </Badge>
                          {pages.map(p => (
                            <SourceLink key={p} s={r.s} page={p} />
                          ))}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
        <div className="flex flex-col gap-4">
          {d.led.length > 0 && <LedMotions person={person} led={d.led} />}
          <Section title="Gremien" description="Wortmeldungen in Rat und Ausschüssen">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gremium</TableHead>
                  <TableHead className="text-right">Wortm.</TableHead>
                  <TableHead className="text-right">Sitzungen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.gremien.map(r => (
                  <TableRow key={r.g}>
                    <TableCell className="wrap-anywhere hyphens-auto whitespace-normal">{GREMIUM_NAMES[r.g]}</TableCell>
                    <TableCell className="text-right tabular-nums">{nf.format(r.n)}</TableCell>
                    <TableCell className="text-right tabular-nums">{nf.format(r.ses)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
          <Section
            title="Ähnliches Themenprofil"
            description={`Personen, deren Wortmeldungen sich am ähnlichsten auf die Themen verteilen (ab ${MIN_FOR_SIMILAR} inhaltlichen Wortmeldungen)`}
          >
            {d.similar.length === 0 ? (
              <Note>Zu wenige Wortmeldungen für einen Vergleich.</Note>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-right">Ähnlichkeit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.similar.map(s => (
                    <TableRow key={s.pi}>
                      <TableCell className="whitespace-normal">
                        <MemberLink m={mainId(people[s.pi].ids)} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(s.sim)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
          <Section
            title="Störfeuer"
            description="Geschäftsordnungsanträge, persönliche Erklärungen, Zwischen- und Ordnungsrufe mit Fundstelle in der Niederschrift"
          >
            {d.di.length === 0 ? (
              <Note>Keine zugeordneten Ereignisse.</Note>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Datum</TableHead>
                    <TableHead>Was</TableHead>
                    <TableHead className="hidden sm:table-cell">Thema</TableHead>
                    <TableHead className="text-right">Quelle</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...d.di]
                    .sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date))
                    .map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums">{fmtDate(sessions[r[0]].date)}</TableCell>
                        <TableCell className="wrap-anywhere hyphens-auto whitespace-normal">
                          {DISRUPT_TYPES[r[1]]}
                        </TableCell>
                        <TableCell className="hidden whitespace-normal text-muted-foreground sm:table-cell">
                          {TOPICS[r[4]]}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          <SourceLink s={r[0]} page={r[5]} />
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </div>
      </Grid>
      <Note>
        Fundstellen verweisen auf die öffentliche Niederschrift im Ratsinformationssystem der Stadt; „S.“ ist die Seite
        im PDF, auf der der Name zum Beratungspunkt genannt wird. Lesebeispiel Themen: {fmtLift(1.5)} heißt, das Thema
        kommt bei {person.name} anderthalbmal so oft vor wie in der Fraktion insgesamt.
      </Note>
    </>
  )
}

function LedMotions({ person, led }: { person: Person; led: typeof motions }) {
  const hydrated = useHydrated()
  const n = (g: OutcomeGroup) => led.filter(m => outcomeGroup(m[3]) === g).length
  const span = yearSpan(led.map(m => m[0]))
  return (
    <Section
      title="Anträge"
      description={`Fraktionsanträge, zu denen ${person.name} als Erste*r der antragstellenden Fraktionen gesprochen hat`}
      action={
        <Button asChild variant="outline" size="sm">
          {/* the search goes on after hydration, like the Fraktion page's link: the prerender crawler would follow it */}
          <Link to="/antraege/" search={hydrated ? { suche: person.name } : {}}>
            Alle mit Titel
          </Link>
        </Button>
      }
    >
      <p className="text-sm">
        Wortführung bei <b>{nf.format(led.length)}</b> {led.length === 1 ? 'Antrag' : 'Anträgen'}
        {span && <> ({spanLabel(span)})</>}: {nf.format(n('angenommen'))} angenommen, {nf.format(n('abgelehnt'))}{' '}
        abgelehnt, {nf.format(n('ohne Entscheidung'))} ohne Entscheidung.
      </p>
    </Section>
  )
}
