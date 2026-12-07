import { Link } from '@tanstack/react-router'
import { ArrowRight, X } from 'lucide-react'

import {
  Disruptions,
  Durations,
  GenderByParty,
  GenderTimeline,
  MemberTable,
  MotionSuccess,
  SpeechTimeline,
  TopicProfile,
  VoteOutcomes,
} from '@/components/Charts'
import { FilterBar } from '@/components/FilterBar'
import { Grid, Kpis, MemberLink, Section } from '@/components/Shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { GENDER_LABEL, PARTIES, TOPICS, WP_LABEL, members, sessions } from '@/data'
import { useFiltered, type Filters } from '@/filters'
import { initialFilters, useDashboardFilters } from '@/hooks/dashboard'
import { nf } from '@/stats'
import { memberLink } from '@/ui'

export function Dashboard() {
  const [f, setF] = useDashboardFilters()
  const set = (n: Filters) => setF(n.from > n.to ? { ...n, to: n.from } : n)
  const d = useFiltered(f)

  const durs = d.ses.filter(s => s.dur).map(s => s.dur!)
  const avgDur = durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : 0
  const decided = d.vo.filter(v => v[1] <= 2)
  const unanimous = decided.length ? decided.filter(v => v[1] === 0).length / decided.length : 0
  const spKnown = d.spAll.filter(([, m]) => members[m].gender >= 0)
  const womenShare = spKnown.length ? spKnown.filter(([, m]) => members[m].gender === 1).length / spKnown.length : 0

  // active filters as removable badges
  const active: [string, Filters][] = [
    ...f.wps.map(w => [`WP ${WP_LABEL[w]}`, { ...f, wps: f.wps.filter(x => x !== w) }] as [string, Filters]),
    ...(f.from !== initialFilters.from || f.to !== initialFilters.to
      ? [[`${f.from}–${f.to}`, { ...f, from: initialFilters.from, to: initialFilters.to }] as [string, Filters]]
      : []),
    ...f.parties.map(p => [PARTIES[p], { ...f, parties: f.parties.filter(x => x !== p) }] as [string, Filters]),
    ...(f.gender !== null ? [[GENDER_LABEL[f.gender], { ...f, gender: null }] as [string, Filters]] : []),
    ...(f.member !== null ? [[members[f.member].name, { ...f, member: null }] as [string, Filters]] : []),
    ...f.topics.map(t => [TOPICS[t], { ...f, topics: f.topics.filter(x => x !== t) }] as [string, Filters]),
  ]

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Übersicht</h1>
        <p className="text-sm text-muted-foreground">
          {sessions.length} Ratssitzungen von 2003 bis 2026, ausgewertet aus den öffentlichen Niederschriften.
        </p>
      </div>
      <FilterBar f={f} set={set} reset={() => setF(initialFilters)} dirty={active.length > 0} />
      {active.length > 0 && (
        <div className="-mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Auswahl:
          {active.map(([l, next]) => (
            <Badge key={l} variant="secondary" asChild className="pr-1">
              <button onClick={() => set(next)} aria-label={`${l} entfernen`}>
                {l}
                <X />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {f.member !== null && (
        <Card size="sm">
          <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-base">
              <MemberLink m={f.member} />
            </span>
            <span className="text-xs text-muted-foreground">
              {nf.format(d.sp.length)} Wortmeldungen · {d.di.length} Störfeuer-Ereignisse · Anträge unten = Anträge der
              eigenen Fraktion
            </span>
            <Button asChild size="sm" variant="outline" className="ml-auto">
              <Link {...memberLink(f.member)}>
                Profilseite öffnen
                <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Kpis
        items={[
          [nf.format(d.ses.length), 'Sitzungen'],
          [nf.format(d.sp.length), 'Wortmeldungen'],
          [spKnown.length ? `${Math.round(womenShare * 100)} %` : '–', 'Frauenanteil an Wortmeldungen'],
          [nf.format(d.mo.length), 'Fraktionsanträge'],
          [nf.format(d.vo.length), 'Abstimmungsergebnisse'],
          [`${Math.round(unanimous * 100)} %`, 'einstimmig (von entschiedenen)'],
          [`${Math.floor(avgDur / 60)} h ${Math.round(avgDur % 60)} min`, '⌀ Sitzungsdauer'],
        ]}
      />

      <Grid>
        <TopicProfile d={d} f={f} set={set} />
        <Disruptions d={d} f={f} set={set} />
      </Grid>
      <Grid>
        <SpeechTimeline d={d} />
        <MemberTable d={d} f={f} set={set} />
      </Grid>
      <Grid>
        <GenderTimeline d={d} f={f} set={set} />
        <GenderByParty d={d} f={f} set={set} />
      </Grid>
      <Grid>
        <MotionSuccess d={d} />
        <VoteOutcomes d={d} />
      </Grid>
      <Grid>
        <Durations d={d} />
        <Section title="Methodik">
          <div className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
            <p>
              Quelle: öffentliche Niederschriften des Rats im Ratsinformationssystem Mönchengladbach (136 von 152
              Sitzungen haben ein öffentliches Protokoll). Alle Werte wurden automatisch per Textmuster extrahiert und
              sind Näherungen.
            </p>
            <p>
              <b className="text-foreground">Wortmeldung</b> = ein Mitglied wird bei einem Beratungspunkt als Redner
              genannt (einzeln, z.&nbsp;B. „RH X erklärt …“, oder in der Liste der Diskussionsteilnehmer).
              Anwesenheits-, Besetzungs- und Wahllisten zählen nicht.
            </p>
            <p>
              <b className="text-foreground">Themen</b> werden über Stichwörter im Titel und Text des Beratungspunkts
              zugeordnet. <b className="text-foreground">Erfolgsquote</b> = Anteil angenommener Anträge, soweit ein
              Abstimmungsergebnis zugeordnet werden konnte.
            </p>
            <p>
              <b className="text-foreground">Fraktion</b> = die Fraktion der Person zum Zeitpunkt der Sitzung. Aus allen
              Fraktionsangaben neben dem Namen entsteht je Person eine Zeitleiste; Wechsel innerhalb einer Wahlperiode
              (z.&nbsp;B. Gutowski: Piraten → FDP im Dezember 2016) werden berücksichtigt, einzelne abweichende Angaben
              gelten als Tippfehler. Ohne Angabe in einer Wahlperiode gilt die nächstgelegene. „Andere“ fasst
              Fraktionslose und Kleingruppen wie Linke Liste (Lilo), ALFA oder Bündnis Deutschland zusammen.
            </p>
            <p>
              <b className="text-foreground">Geschlecht</b> wird aus der Anrede im Protokoll abgeleitet (Ratsfrau/RF
              bzw. Ratsherr/RH, Bürgermeisterin/Bürgermeister). Maßgeblich ist immer die jüngste Anrede, nicht die
              häufigste, sodass alle Personen mit ihrem aktuellen Geschlecht erscheinen. Der Geschlechterfilter wirkt
              auf Wortmeldungen und personenbezogenes Störfeuer; die Grafiken zur Geschlechterverteilung zeigen stets
              beide Gruppen.
            </p>
            <p>
              Ältere Protokolle (vor etwa 2009) nennen Redner seltener, daher sind frühe Jahre unterrepräsentiert. Die
              Filter für Fraktion und Mitglied wirken auf Wortmeldungen, Anträge und Störfeuer; Sitzungen,
              Abstimmungsergebnisse und Sitzungsdauer werden nur auf die Wahlperioden eingeschränkt, in denen Fraktion
              bzw. Mitglied im Rat saßen. Konstituierende Sitzungen (2004, 2009, 2014, 2025) haben viele
              Wahl-Tagesordnungspunkte mit jeweils eigener Rednerliste und fallen daher bei den Wortmeldungen auf.
            </p>
          </div>
        </Section>
      </Grid>
    </>
  )
}
