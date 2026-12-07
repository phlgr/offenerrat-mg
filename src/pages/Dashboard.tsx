import { X } from 'lucide-react'

import {
  Disruptions,
  Gender,
  MemberTable,
  MotionSuccess,
  SpeechTimeline,
  TopicProfile,
  VoteOutcomes,
} from '@/components/Charts'
import { FilterBar } from '@/components/FilterBar'
import { Grid, Kpis, Section } from '@/components/Shared'
import { Badge } from '@/components/ui/badge'
import { GENDER_LABEL, GREMIEN, GREMIUM_NAMES, PARTIES, TOPICS, members, sessions } from '@/data'
import { FULL_RANGE, rangeLabel, useFiltered, type Filters } from '@/filters'
import { initialFilters, useDashboardFilters } from '@/hooks/dashboard'
import { nf } from '@/stats'

const withMinutes = sessions.filter(s => s.hasMinutes).length

export function Dashboard() {
  const [f, set] = useDashboardFilters()
  const d = useFiltered(f)

  const spKnown = d.spAll.filter(([, m]) => members[m].gender >= 0)
  const womenShare = spKnown.length ? spKnown.filter(([, m]) => members[m].gender === 1).length / spKnown.length : 0

  const time = rangeLabel(f)
  // active filters as removable badges
  const active: [string, Filters][] = [
    ...(time ? [[time, { ...f, ...FULL_RANGE }] as [string, Filters]] : []),
    ...f.parties.map(p => [PARTIES[p], { ...f, parties: f.parties.filter(x => x !== p) }] as [string, Filters]),
    ...(f.gender !== null ? [[GENDER_LABEL[f.gender], { ...f, gender: null }] as [string, Filters]] : []),
    ...f.topics.map(t => [TOPICS[t], { ...f, topics: f.topics.filter(x => x !== t) }] as [string, Filters]),
    ...f.gremien.map(g => [GREMIUM_NAMES[g], { ...f, gremien: f.gremien.filter(x => x !== g) }] as [string, Filters]),
  ]

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Übersicht</h1>
        <p className="text-sm text-muted-foreground">
          {nf.format(sessions.length)} Sitzungen des Rats und von {GREMIEN.length - 1} Ausschüssen von 2003 bis 2026,
          ausgewertet aus den öffentlichen Niederschriften.
        </p>
      </div>
      <FilterBar f={f} set={set} reset={() => set(initialFilters)} dirty={active.length > 0} />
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

      <Kpis
        items={[
          [nf.format(d.ses.length), 'Sitzungen'],
          [nf.format(d.sp.length), 'Wortmeldungen'],
          [spKnown.length ? `${Math.round(womenShare * 100)} %` : '–', 'Frauenanteil an Wortmeldungen'],
          [nf.format(d.mo.length), 'Fraktionsanträge'],
        ]}
      />

      <Grid>
        <TopicProfile d={d} f={f} set={set} />
        <Disruptions d={d} f={f} set={set} />
      </Grid>
      <Grid>
        <SpeechTimeline d={d} />
        <MemberTable d={d} />
      </Grid>
      <Grid>
        <Gender d={d} f={f} set={set} />
        <VoteOutcomes d={d} />
      </Grid>
      <Grid>
        <MotionSuccess d={d} />
        <Section title="Methodik">
          <div className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
            <p>
              Quelle: öffentliche Niederschriften des Rats und seiner Ausschüsse im Ratsinformationssystem
              Mönchengladbach ({nf.format(withMinutes)} von {nf.format(sessions.length)} Sitzungen haben ein
              öffentliches Protokoll; manche Ausschüsse veröffentlichen über längere Zeit keine). Alle Werte wurden
              automatisch per Textmuster extrahiert und sind Näherungen.
            </p>
            <p>
              <b className="text-foreground">Wortmeldung</b> = ein Mitglied wird bei einem Beratungspunkt als Redner
              genannt (einzeln, z.&nbsp;B. „RH X erklärt …“, oder in der Liste der Diskussionsteilnehmer).
              Anwesenheits-, Besetzungs- und Wahllisten zählen nicht. Ausschussprotokolle fassen die Beratung oft
              knapper zusammen als die des Rats, Wortmeldungen sind dort also nur grob vergleichbar.
            </p>
            <p>
              <b className="text-foreground">Sachkundige Bürgerinnen und Bürger</b> (sB) sitzen für eine Fraktion in
              Ausschüssen, ohne dem Rat anzugehören. Sie zählen mit ihren Wortmeldungen in Ausschüssen; ihre Fraktion
              stammt aus der Angabe im Protokoll, aus der Ausschussbesetzung im Rat oder für die laufende Wahlperiode
              aus dem Ratsinformationssystem. Ohne bekannte Fraktion bleibt eine Wortmeldung unberücksichtigt.
            </p>
            <p>
              <b className="text-foreground">Themen</b> werden über Stichwörter im Titel und Text des Beratungspunkts
              zugeordnet. In einem Fachausschuss gilt sein Thema nur, wenn kein Stichwort eindeutig ist (z. B.
              Sozialausschuss: Soziales & Gesundheit statt „Sonstiges“). Kommt ein Punkt laut Niederschrift auf
              Empfehlung eines Fachausschusses in den Rat, Haupt- oder Finanzausschuss, erhält er das Thema dieses
              Ausschusses. Wahlen, Besetzungen und Formalia bleiben bei „Rat, Gremien & Personal“.{' '}
              <b className="text-foreground">Erfolgsquote</b> = Anteil angenommener Anträge, soweit ein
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
              nur auf zusammengefasste Wortmeldungen (Kennzahlen, Themen, Zeitverlauf). Die Grafiken zur
              Geschlechterverteilung zeigen stets beide Gruppen, und Listen einzelner Personen ändern sich mit dem
              Filter nicht, damit sich daraus nicht das Geschlecht einzelner Personen ablesen lässt.
            </p>
            <p>
              Ältere Protokolle (vor etwa 2009) nennen Redner seltener, daher sind frühe Jahre unterrepräsentiert. Der
              Fraktionsfilter wirkt auf Wortmeldungen, Anträge und Störfeuer; Sitzungen und Abstimmungsergebnisse werden
              nur auf die Wahlperioden eingeschränkt, in denen die Fraktion im Rat saß. Konstituierende Sitzungen (2004,
              2009, 2014, 2025) haben viele Wahl-Tagesordnungspunkte mit jeweils eigener Rednerliste und fallen daher
              bei den Wortmeldungen auf.
            </p>
          </div>
        </Section>
      </Grid>
    </>
  )
}
