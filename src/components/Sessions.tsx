import { useMemo } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GREMIUM_NAMES, RAT_INDEX, sessions, speech } from '@/data'
import type { Filtered } from '@/filters'
import { fmtDate, fmtDuration, nf } from '@/stats'
import { axis } from '@/ui'

import { Legend, Note, Section, SourceLink } from './Shared'

const SERIES = [
  ['Rat', 'var(--o0)'],
  ['Ausschüsse', 'var(--o1)'],
] as const
const config: ChartConfig = Object.fromEntries(SERIES.map(([k, color]) => [k, { label: k, color }]))
const speechPerSession = sessions.map(() => 0)
for (const [s] of speech) speechPerSession[s]++

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function SessionLength({ d }: { d: Filtered }) {
  const { perYear, longest, total, timed } = useMemo(() => {
    const timedSessions = d.ses.filter(s => s.dur !== null)
    const byYear = new Map<number, [number[], number[]]>()
    for (const s of timedSessions) {
      const r = byYear.get(s.year) ?? [[], []]
      r[s.gremium === RAT_INDEX ? 0 : 1].push(s.dur!)
      byYear.set(s.year, r)
    }
    const years = [...byYear.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, [rat, other]]) => ({
        year,
        Rat: rat.length >= 3 ? median(rat) : null,
        Ausschüsse: other.length >= 3 ? median(other) : null,
      }))
    const top = [...timedSessions].sort((a, b) => b.dur! - a.dur! || b.date.localeCompare(a.date)).slice(0, 5)
    return {
      perYear: years,
      longest: top,
      total: timedSessions.reduce((a, s) => a + s.dur!, 0),
      timed: timedSessions.length,
    }
  }, [d])
  const shown = SERIES.filter(([k]) => perYear.some(r => r[k] !== null))
  return (
    <Section
      title="Wie lange wird getagt?"
      description="Mittlere Sitzungsdauer (Median) je Jahr, laut Beginn und Ende in der Niederschrift"
    >
      {timed === 0 ? (
        <Note>Keine Sitzungen mit bekannter Dauer in der aktuellen Auswahl.</Note>
      ) : (
        <>
          <Legend items={shown.map(([k, c]) => [k, c])} />
          <ChartContainer config={config} className="aspect-auto h-[200px] w-full">
            <LineChart data={perYear} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid {...axis.grid} />
              <XAxis dataKey="year" {...axis.x} interval="preserveStartEnd" />
              <YAxis {...axis.y} width={40} tickFormatter={v => `${Math.round(v / 60)} h`} ticks={[0, 120, 240, 360]} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, p) => p[0]?.payload?.year}
                    formatter={(v, name) => (
                      <span className="flex w-full justify-between gap-3">
                        <span className="text-muted-foreground">{name}</span>
                        <span className="font-medium tabular-nums">{fmtDuration(Number(v))}</span>
                      </span>
                    )}
                  />
                }
              />
              {shown.map(([k, c]) => (
                <Line
                  key={k}
                  dataKey={k}
                  stroke={c}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ChartContainer>
          <Note className="mt-2">
            {nf.format(timed)} Sitzungen mit bekannter Dauer, zusammen{' '}
            <b className="text-foreground">{nf.format(Math.round(total / 60))} Stunden</b>.
          </Note>
          <h3 className="mt-4 mb-1 text-sm font-medium">Längste Sitzungen</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Gremium</TableHead>
                <TableHead className="text-right">Dauer</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Wortm.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {longest.map(s => (
                <TableRow key={s.i}>
                  <TableCell className="tabular-nums">
                    <SourceLink s={s.i}>{fmtDate(s.date)}</SourceLink>
                  </TableCell>
                  <TableCell className="max-w-28 truncate sm:max-w-48" title={GREMIUM_NAMES[s.gremium]}>
                    {GREMIUM_NAMES[s.gremium]}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">{fmtDuration(s.dur!)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {s.hasMinutes ? nf.format(speechPerSession[s.i]) : '–'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </Section>
  )
}
