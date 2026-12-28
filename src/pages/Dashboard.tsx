import { Link } from '@tanstack/react-router'
import { Suspense, memo, useDeferredValue } from 'react'

import {
  Disruptions,
  Gender,
  MemberTable,
  MotionSuccess,
  SpeechTimeline,
  TopicProfile,
  VoteOutcomes,
} from '@/components/Charts'
import { ActiveFilters, FilterBar } from '@/components/FilterBar'
import { Alliances, TopicTrends } from '@/components/Insights'
import { SessionLength } from '@/components/Sessions'
import { Grid, Kpis, Section } from '@/components/Shared'
import { GREMIEN, members, RAT_INDEX, sessions } from '@/data'
import { activeFilters, initialFilters, useFiltered, type Filters } from '@/filters'
import { useDashboardFilters } from '@/hooks/dashboard'
import { cn } from '@/lib/utils'
import { fmtDate, nf } from '@/stats'

const withMinutes = sessions.filter(s => s.hasMinutes).length
const rat = sessions.filter(s => s.gremium === RAT_INDEX).sort((a, b) => b.date.localeCompare(a.date))
const awaitingMinutes = rat.slice(
  0,
  rat.findIndex(s => s.hasMinutes),
)

export function Dashboard() {
  const [f, set] = useDashboardFilters()
  const deferred = useDeferredValue(f)
  const stale = deferred !== f

  const active = activeFilters(f)

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Übersicht</h1>
        <p className="text-sm text-muted-foreground">
          Wer im Rat und in {GREMIEN.length - 1} Ausschüssen wie oft spricht, worüber und mit welchem Ergebnis.
          Ausgewertet aus den öffentlichen Niederschriften von {nf.format(sessions.length)} Sitzungen seit 2003.
        </p>
        {awaitingMinutes.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Noch ohne Niederschrift: Ratssitzung vom {awaitingMinutes.map(s => fmtDate(s.date)).join(', ')}. Anträge aus
            der Tagesordnung sind schon enthalten, Wortmeldungen und Abstimmungen folgen, sobald die Stadt sie
            veröffentlicht.
          </p>
        )}
      </div>
      <FilterBar f={f} set={set} reset={() => set(initialFilters)} count={active.length} />
      <ActiveFilters active={active} set={set} />

      <div
        aria-busy={stale}
        className={cn('flex flex-col gap-4 transition-opacity duration-200', stale && 'opacity-60')}
      >
        <Panels f={deferred} set={set} />
      </div>
    </>
  )
}

const Panels = memo(function Panels({ f, set }: { f: Filters; set: (f: Filters) => void }) {
  const d = useFiltered(f)
  const spKnown = d.spAnyGender.filter(([, m]) => members[m].gender >= 0)
  const womenShare = spKnown.length ? spKnown.filter(([, m]) => members[m].gender === 1).length / spKnown.length : 0
  return (
    <>
      <Kpis
        items={[
          [nf.format(d.ses.length), 'Sitzungen'],
          [nf.format(d.sp.length), 'Wortmeldungen'],
          [spKnown.length ? `${Math.round(womenShare * 100)} %` : '–', 'Frauenanteil an Wortmeldungen'],
          [nf.format(d.mo.length), 'Fraktionsanträge'],
        ]}
      />

      <Suspense>
        <Grid>
          <TopicProfile d={d} f={f} set={set} />
          <Disruptions d={d} f={f} set={set} />
        </Grid>
      </Suspense>
      <Suspense>
        <TopicTrends d={d} f={f} set={set} />
      </Suspense>
      <Suspense>
        <Grid>
          <SpeechTimeline d={d} />
          <MemberTable d={d} />
        </Grid>
      </Suspense>
      <Suspense>
        <Grid>
          <Gender d={d} f={f} set={set} />
          <VoteOutcomes d={d} />
        </Grid>
      </Suspense>
      <Suspense>
        <Grid>
          <MotionSuccess d={d} />
          <Alliances d={d} f={f} set={set} />
        </Grid>
      </Suspense>
      <Suspense>
        <Grid>
          <SessionLength d={d} />
          <Section title="Methodik">
            <div className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
              <p>
                Quelle: öffentliche Niederschriften des Rats und seiner Ausschüsse im Ratsinformationssystem
                Mönchengladbach ({nf.format(withMinutes)} von {nf.format(sessions.length)} Sitzungen haben ein
                öffentliches Protokoll). Feste Textmuster lesen alle Werte automatisch aus, daher sind es Näherungen.
              </p>
              <p>
                Eine <b className="text-foreground">Wortmeldung</b> zählt, wenn das Protokoll ein Mitglied bei einem
                Beratungspunkt als Redner nennt, höchstens einmal pro Punkt. Sie gilt für die{' '}
                <b className="text-foreground">Fraktion</b>, der die Person am Tag der Sitzung angehörte.{' '}
                <b className="text-foreground">Themen</b> ergeben sich aus Stichwörtern. Wie ausführlich Redner genannt
                werden, schwankt zwischen Jahren und Gremien.
              </p>
              <p>
                <Link to="/methodik/" className="font-medium text-foreground underline underline-offset-4">
                  Ausführliche Methodik: Quellen, Regeln und Grenzen →
                </Link>
              </p>
            </div>
          </Section>
        </Grid>
      </Suspense>
    </>
  )
})
