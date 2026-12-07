import { ArrowRight } from 'lucide-react'
import { Fragment, useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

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
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DISRUPT_TYPES,
  PARTIES,
  TOPICS,
  disrupt,
  gremiumOf,
  GREMIUM_NAMES,
  members,
  partyColor,
  people,
  personOf,
  sessions,
  speech,
  type Person,
} from '@/data'
import {
  cosine,
  fmtDate,
  fmtLift,
  fmtMonth,
  fmtPct,
  nf,
  shares,
  spanLabel,
  substantive,
  topicCounts,
  yearSpan,
} from '@/stats'
import { axis } from '@/ui'

/** topic vectors of everyone with enough activity, for "similar profiles" */
const MIN_FOR_SIMILAR = 25
const speechCount = members.map(() => 0)
for (const [, m] of speech) speechCount[m]++
/** the member entry a person spoke for most often (for links/colour) */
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
    .filter(([, c]) => c.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0) >= MIN_FOR_SIMILAR)
    .map(([pi, c]) => ({ pi, vec: shares(c) }))
})()

export function MemberPage({ person }: { person: Person }) {
  const ids = person.ids
  const d = useMemo(() => {
    const sp = speech.filter(r => ids.includes(r[1]))
    const di = disrupt.filter(r => ids.includes(r[2]))
    const counts = topicCounts(sp)
    // per Fraktion: own rows, Fraktion baseline over the same years, rank within Fraktion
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
    // Gremien the person spoke in: [gremium, Wortmeldungen, sessions], most first
    const byGremium = new Map<number, { n: number; ses: Set<number> }>()
    for (const [s] of sp) {
      const g = byGremium.get(sessions[s].gremium) ?? { n: 0, ses: new Set<number>() }
      g.n++
      g.ses.add(s)
      byGremium.set(sessions[s].gremium, g)
    }
    const gremien = [...byGremium.entries()].map(([g, v]) => ({ g, n: v.n, ses: v.ses.size })).sort((a, b) => b.n - a.n)
    // only sessions of those Gremien count: nobody sits in every committee
    const withMinutes = sessions.filter(
      s => s.hasMinutes && byGremium.has(s.gremium) && span && s.year >= span[0] && s.year <= span[1],
    ).length
    // per year, stacked by Fraktion
    const years = span ? Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i) : []
    const rows = new Map<number, Record<string, number>>(years.map(y => [y, { year: y }]))
    for (const [s, m] of sp) {
      const r = rows.get(sessions[s].year)!
      const k = PARTIES[members[m].party]
      r[k] = (r[k] ?? 0) + 1
    }
    // latest sessions with the topics spoken on and the minutes pages of those Wortmeldungen
    const recent = [...spokeIn]
      .sort((a, b) => sessions[b].date.localeCompare(sessions[a].date))
      .slice(0, 12)
      .map(s => {
        const pages = new Map<number, Set<number>>()
        for (const r of sp) if (r[0] === s) pages.set(r[2], (pages.get(r[2]) ?? new Set()).add(r[3]))
        return { s, topics: [...pages.entries()].map(([t, ps]) => ({ t, pages: [...ps].sort((a, b) => a - b) })) }
      })
    // similar profiles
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
  }, [ids, person])

  const parties = [...new Set(d.byParty.map(b => b.p))]
  const color = partyColor(d.main.p)
  const substantiveN = d.counts.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)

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
                  {b.first ? `${fmtMonth(b.first)}–${fmtMonth(b.last)}` : '–'}
                </span>
              </PartyChip>
            </Fragment>
          ))}
          {d.byParty.length > 1 && (
            <span className="text-xs text-muted-foreground">Fraktion laut Protokoll, Zeitraum der Wortmeldungen</span>
          )}
        </div>
      </PageHero>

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
          <ChartContainer
            config={Object.fromEntries(parties.map(p => [PARTIES[p], { label: PARTIES[p] }]))}
            className="aspect-auto h-[240px] w-full"
          >
            <BarChart data={d.perYear} margin={{ left: 0, right: 4, top: 4 }}>
              <CartesianGrid {...axis.grid} />
              <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
              <YAxis {...axis.y} allowDecimals={false} />
              <ChartTooltip
                cursor={{ fill: 'var(--muted)' }}
                content={<ChartTooltipContent labelFormatter={(_, p) => p[0]?.payload?.year} />}
              />
              {parties.map((p, i) => (
                <Bar
                  key={p}
                  isAnimationActive={false}
                  dataKey={PARTIES[p]}
                  stackId="a"
                  fill={partyColor(p)}
                  stroke="var(--card)"
                  strokeWidth={1}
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
                <TableHead>Themen und Fundstellen</TableHead>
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
                        <span key={t} className="inline-flex items-center gap-1.5 text-xs">
                          <Badge variant="secondary" className="font-normal">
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
                    <TableCell className="whitespace-normal">{GREMIUM_NAMES[r.g]}</TableCell>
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
                      <TableCell>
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
                    <TableHead>Thema</TableHead>
                    <TableHead className="text-right">Quelle</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...d.di]
                    .sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date))
                    .map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums">{fmtDate(sessions[r[0]].date)}</TableCell>
                        <TableCell>{DISRUPT_TYPES[r[1]]}</TableCell>
                        <TableCell className="text-muted-foreground">{TOPICS[r[4]]}</TableCell>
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
