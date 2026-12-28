import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { Kpis } from '@/components/Shared'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DISRUPT_TYPES,
  GREMIEN,
  RAT_KGRNR,
  TOPICS,
  disrupt,
  members,
  motions,
  people,
  sessions,
  speech,
  votes,
} from '@/data'
import { nf } from '@/stats'

const RIS = 'https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi'
const REPO = 'https://github.com/phlgr/offenerrat-mg'

const withMinutes = sessions.filter(s => s.hasMinutes).length
const sbCount = people.filter(p => p.ids.some(id => members[id].sb)).length
const withVote = new Set(votes.map(v => v[0]))
const withSpeech = new Set(speech.map(r => r[0]))
const minutesNoVote = sessions.filter((s, i) => s.hasMinutes && !withVote.has(i)).length
const minutesNoSpeech = sessions.filter((s, i) => s.hasMinutes && !withSpeech.has(i)).length
const disruptUnassigned = disrupt.filter(r => r[2] < 0 && r[3] < 0).length

const perGremium = GREMIEN.map(([kgrnr, name], g) => {
  const ses = sessions.filter(s => s.gremium === g)
  return {
    kgrnr,
    name,
    n: ses.length,
    prot: ses.filter(s => s.hasMinutes).length,
    speech: speech.filter(([s]) => sessions[s].gremium === g).length,
  }
})

const SECTIONS: [string, string][] = [
  ['kurz', 'Kurzfassung'],
  ['quelle', 'Quelle'],
  ['gliederung', 'Beratungspunkte'],
  ['abstimmungen', 'Abstimmungen & Anträge'],
  ['themen', 'Themen'],
  ['wortmeldungen', 'Wortmeldungen'],
  ['fraktion', 'Fraktion'],
  ['geschlecht', 'Geschlecht'],
  ['stoerfeuer', 'Störfeuer'],
  ['grenzen', 'Grenzen'],
]

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      <Card>
        <CardContent className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground [&_b]:font-medium [&_b]:text-foreground">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
          {children}
        </CardContent>
      </Card>
    </section>
  )
}

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-foreground underline underline-offset-4 hover:decoration-2"
    >
      {children}
    </a>
  )
}

function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted-foreground/60">{children}</ul>
}

function RuleTable({ head, rows }: { head: string; rows: readonly (readonly [string, string])[] }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            <TableHead>{head}</TableHead>
            <TableHead>Erkannt an</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([a, b]) => (
            <TableRow key={a}>
              <TableCell className="font-medium wrap-anywhere hyphens-auto whitespace-normal text-foreground">
                {a}
              </TableCell>
              <TableCell className="whitespace-normal">{b}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function Methodik() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Methodik</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Woher die Daten stammen und wie aus den Niederschriften Wortmeldungen, Themen, Anträge, Abstimmungsergebnisse
          und Störfeuer werden.
        </p>
      </div>

      <Kpis
        items={[
          [nf.format(sessions.length), 'Sitzungen in den Sitzungslisten'],
          [nf.format(withMinutes), 'davon mit öffentlicher Niederschrift'],
          [nf.format(speech.length), 'erkannte Wortmeldungen'],
          [nf.format(people.length), 'erkannte Personen'],
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Inhalt" className="hidden lg:block">
          <ol className="sticky top-20 flex flex-col gap-0.5 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="block rounded-md px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex max-w-3xl min-w-0 flex-col gap-4">
          <Part id="kurz" title="Kurzfassung">
            <p>
              Offener Rat liest die <b>öffentlichen Niederschriften</b> des Rats der Stadt Mönchengladbach und von{' '}
              {GREMIEN.length - 1} Ausschüssen. Ein Skript wandelt die PDFs in Text um und sucht darin mit festen
              Textmustern, wer bei einem Tagesordnungspunkt genannt wird und für welche Fraktion, wie die Abstimmung
              ausging, wer einen Antrag gestellt hat und wo es Zwischenrufe oder Geschäftsordnungsanträge gab.
            </p>
            <p>
              Es gibt <b>keine Korrekturen von Hand</b> und keine KI-Auswertung, nur allgemeine Regeln und eine kurze
              Liste von Namensvarianten. Wortmeldungen und Störfeuer verlinken direkt auf die Seite im Original-PDF.
              Ausgewertet wird, was im Protokoll steht, nicht was gesagt wurde. Weil sich Protokolle über 20 Jahre
              verändert haben, sind alle Werte <b>Näherungen</b>: gut für Vergleiche und Trends, nicht für Aussagen über
              eine einzelne Wortmeldung.
            </p>
          </Part>

          <Part id="quelle" title="Quelle">
            <p>
              Alle Daten stammen aus dem öffentlichen{' '}
              <Ext href={`${RIS}/si0041.asp?__kgrnr=${RAT_KGRNR}&__cwpall=1`}>
                Ratsinformationssystem (RIS) Mönchengladbach
              </Ext>
              : die Sitzungslisten aller Wahlperioden, die Niederschriften als PDF und die aktuellen Mitgliederlisten.
              Nichtöffentliche Teile, Bezirksvertretungen, Beiräte und Aufsichtsräte sind nicht enthalten. Neue
              Protokolle erscheinen erst, wenn die Auswertung erneut läuft. Gescannte PDFs ohne Textebene liefern keine
              Ergebnisse.
            </p>
            <div className="-mx-1 overflow-x-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Gremium</TableHead>
                    <TableHead className="text-right wrap-anywhere hyphens-auto whitespace-normal">Sitzungen</TableHead>
                    <TableHead className="text-right wrap-anywhere hyphens-auto whitespace-normal">
                      mit Protokoll
                    </TableHead>
                    <TableHead className="text-right wrap-anywhere hyphens-auto whitespace-normal">
                      Wortmeldungen
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {perGremium.map(g => (
                    <TableRow key={g.kgrnr}>
                      <TableCell className="wrap-anywhere hyphens-auto whitespace-normal">
                        <a
                          href={`${RIS}/si0041.asp?__kgrnr=${g.kgrnr}&__cwpall=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground underline decoration-dotted underline-offset-4 hover:decoration-solid"
                        >
                          {g.name}
                        </a>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{nf.format(g.n)}</TableCell>
                      <TableCell className="text-right tabular-nums">{nf.format(g.prot)}</TableCell>
                      <TableCell className="text-right tabular-nums">{nf.format(g.speech)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs">
              Ausschüsse erscheinen unter ihrem heutigen Namen, auch bei früheren Umbenennungen.
            </p>
          </Part>

          <Part id="gliederung" title="Beratungspunkte">
            <p>
              Auf einen beschlossenen Tagesordnungspunkt folgt in den Niederschriften fast immer das Wort{' '}
              <b>„Abstimmungsergebnis“</b>. Die Auswertung teilt den Text an jeder dieser Stellen; jeder Abschnitt davor
              gilt als ein Beratungspunkt. Ein Beratungspunkt ist also ein Textabschnitt, nicht unbedingt ein
              Tagesordnungspunkt: Punkte mit mehreren Abstimmungen zerfallen, Punkte ohne Abstimmung verschmelzen mit
              dem folgenden. Text nach dem letzten Abstimmungsergebnis bleibt unberücksichtigt, auch wenn dort jemand
              spricht, etwa unter „Anfragen und Mitteilungen“. {nf.format(minutesNoVote)} Sitzungen mit Protokoll haben
              kein erkanntes Abstimmungsergebnis, {nf.format(minutesNoSpeech)} keine Wortmeldung.
            </p>
          </Part>

          <Part id="abstimmungen" title="Abstimmungen & Anträge">
            <p>
              Die ersten Zeichen nach „Abstimmungsergebnis“ entscheiden über das Ergebnis; die erste passende Regel
              gewinnt. So entstehen {nf.format(votes.length)} Abstimmungsergebnisse. Wie einzelne Fraktionen abgestimmt
              haben, erfasst die Auswertung nicht.
            </p>
            <RuleTable
              head="Ergebnis"
              rows={[
                ['Kenntnisnahme', '„Kenntnis“'],
                ['Abgelehnt', '„abgelehnt“, „nicht beschlossen“'],
                ['Einstimmig', '„einstimmig“'],
                ['Mehrheitlich', '„Mehrheit“, „Ja-Stimmen“, „beschlossen“, „zugestimmt“'],
                ['Vertagt', '„vertagt“, „zurückgestellt“, „zurückgezogen“, „verwiesen“, „abgesetzt“'],
                ['Sonstiges', 'nichts davon'],
              ]}
            />
            <p>
              <b>Fraktionsanträge</b> stammen aus den Tagesordnungen im Ratsinformationssystem: jeder öffentliche
              Tagesordnungspunkt, dessen amtlicher Titel „Antrag der Fraktion(en) … vom TT.MM.JJJJ“ nennt, auch mit
              abweichend geschriebenem Datum („vom 20.11.“ oder ohne „vom“). Titel und Vorlage sind die des
              Ratsinformationssystems, das Ergebnis ist der dort vermerkte „Beschluss“: „Mit Stimmenmehrheit abgelehnt“
              oder „nicht empfohlen“ zählt als abgelehnt, „verwiesen“ oder „verschoben“ als vertagt, „Vom Antragsteller
              zurückgezogen“ und „Ohne Abstimmung“ als sonstiges. Wo der Beschluss fehlt oder nur „Siehe Niederschrift“
              lautet, gilt das Abstimmungsergebnis aus der Niederschrift. Es gilt auch, wenn sie eine Abstimmung über
              den Antrag festhält, die dem Beschluss widerspricht, etwa bei „Zur Kenntnis genommen“. Stimmte das Gremium
              nur über einen anderen Text ab oder ist das unklar, bleibt es beim Beschluss. Einzelne unklare Fälle sind
              von Hand entschieden. Aus der Niederschrift kommen auch Thema und Seite. Anträge, die nur in der
              Niederschrift stehen (etwa Änderungsanträge in der Sitzung), werden dort an „Antrag der … vom …“ erkannt.
              Als <b>Wortführung</b> gilt, wer aus den antragstellenden Fraktionen in der Niederschrift als Erste*r zum
              Antrag spricht, zwischen der Überschrift des Tagesordnungspunkts und der Abstimmung. Wer den Antrag
              geschrieben oder unterschrieben hat, steht in den Niederschriften nicht; ohne Aussprache gibt es keine
              Wortführung. Gemeinsame Anträge zählen für jede beteiligte Fraktion ({nf.format(motions.length)}{' '}
              insgesamt). Die <b>Erfolgsquote</b> ist der Anteil einstimmig oder mehrheitlich angenommener an allen
              entschiedenen Anträgen. Anträge der Verwaltung und Anregungen von Bürger*innen sind nicht erfasst. Alle
              Anträge mit Titel und Link zur Vorlage stehen in der{' '}
              <Link to="/antraege/" className="underline underline-offset-4">
                Liste aller Anträge
              </Link>
              .
            </p>
          </Part>

          <Part id="themen" title="Themen">
            <p>
              Jeder Beratungspunkt bekommt genau ein Thema aus {TOPICS.length - 1} Feldern (plus „Sonstiges“), anhand
              von Stichwörtern im Titel und, ohne Treffer dort, im Text. In Fachausschüssen gibt deren Fachgebiet bei
              Gleichstand oder fehlenden Treffern den Ausschlag; im Rat zählt der erste in der Beschlussempfehlung
              genannte Fachausschuss.
            </p>
            <p className="text-xs">Themen: {TOPICS.join(' · ')}.</p>
          </Part>

          <Part id="wortmeldungen" title="Wortmeldungen">
            <p>
              Redner stehen meist mit Anrede und Nachnamen im Protokoll, etwa „RH Schmitz (CDU)“, „RF Dr. Muster“ oder
              „sB Hölters“. Erkannt werden die Anreden <b>Ratsherr/Ratsfrau, Bürgermeister/in</b> und{' '}
              <b>sachkundige/r Bürger/in</b> in ihren üblichen Abkürzungen; „Herr“/„Frau“ allein reicht nicht. Wer
              gemeint ist, entscheidet die <b>Anwesenheitsliste</b>: zuerst der Sitzung, dann der Wahlperiode. Vorname,
              Titel, Anrede und Fraktion helfen bei Gleichnamigen; bleibt es mehrdeutig, wird die Nennung{' '}
              <b>verworfen</b> statt geraten.
            </p>
            <p>
              Jede Nennung einer Person in einem Beratungspunkt zählt als Wortmeldung, <b>höchstens einmal pro Punkt</b>
              . Ausgenommen sind Namenslisten ohne Rednerüberschrift sowie Personen, die nur{' '}
              <b>vorgeschlagen, gewählt, entsandt oder verpflichtet</b> werden, Stimmen zählen, fehlen, den Raum
              verlassen oder befangen sind. Länge und Inhalt eines Beitrags werden nicht bewertet. Die Verwaltung zählt
              nicht mit, nur Ratsmitglieder und {nf.format(sbCount)} sachkundige Bürger*innen.
            </p>
            <p>
              Ratsmitglieder ohne erfasste Wortmeldung erscheinen trotzdem mit eigener Seite: Sie stehen auf den
              Anwesenheitslisten der Ratssitzungen, ihre Fraktion ergibt sich wie unten aus den Protokollen der
              jeweiligen Wahlperiode, zuletzt aus der Mitgliederliste im RIS. Ohne bekannte Fraktion fehlen sie, das
              betrifft vor allem die frühen Niederschriften.
            </p>
          </Part>

          <Part id="fraktion" title="Fraktion">
            <p>
              Jede Wortmeldung zählt für die Fraktion, der die Person <b>am Tag der Sitzung</b> angehörte. Dafür
              entsteht aus allen Fraktionsangaben hinter ihrem Namen in den Protokollen eine Zeitleiste. Einzelne
              abweichende Angaben gelten als Tippfehler, echte <b>Wechsel</b> bleiben erhalten. Fehlen Angaben, gilt die
              nächstgelegene Wahlperiode, zuletzt die aktuelle Mitgliederliste im RIS. Bleibt die Fraktion unbekannt,
              fällt die Wortmeldung heraus.
            </p>
            <p>
              <b>„Andere“</b> fasst Fraktionslose und Kleingruppen zusammen. <b>Wahlperioden</b> beginnen mit der
              konstituierenden Ratssitzung: VII ab Oktober 2004, VIII ab November 2009, IX ab Juli 2014, X ab November
              2020, XI ab November 2025.
            </p>
          </Part>

          <Part id="geschlecht" title="Geschlecht">
            <p>
              Das Geschlecht ergibt sich aus der Anrede in der jüngsten Sitzung mit eindeutiger Angabe. Der Filter wirkt
              nur auf zusammengefasste Wortmeldungen; Listen einzelner Personen ändern sich nicht, damit sich daraus
              nicht das Geschlecht einzelner Personen ablesen lässt.
            </p>
          </Part>

          <Part id="stoerfeuer" title="Störfeuer">
            <p>
              Störfeuer sind Verfahrensereignisse abseits des normalen Ablaufs, erkannt an festen Formulierungen.
              Zugeordnet wird die nächstgenannte Person mit bekannter Fraktion; {nf.format(disruptUnassigned)} von{' '}
              {nf.format(disrupt.length)} Ereignissen bleiben ohne Zuordnung.
            </p>
            <RuleTable
              head="Ereignis"
              rows={[
                [DISRUPT_TYPES[0], '„Geschäftsordnungsantrag“, „zur Geschäftsordnung“'],
                [DISRUPT_TYPES[1], '„beantragt getrennte/geheime/namentliche Abstimmung“'],
                [DISRUPT_TYPES[2], '„persönliche Erklärung“'],
                [DISRUPT_TYPES[3], '„Zwischenruf“'],
                [DISRUPT_TYPES[4], '„Ordnungsruf“'],
              ]}
            />
          </Part>

          <Part id="grenzen" title="Grenzen">
            <List>
              <li>
                <b>Protokollstil statt Redeverhalten.</b> Wie ausführlich Redner genannt werden, schwankt zwischen
                Jahren, Gremien und Schriftführungen.
              </li>
              <li>
                <b>Fehlende Protokolle.</b> {nf.format(sessions.length - withMinutes)} Sitzungen haben keine öffentliche
                Niederschrift, darunter die konstituierende Ratssitzung 2020.
              </li>
              <li>
                <b>Nennung ist nicht Rede.</b> Vorschläge, Wahlen und Besetzungen werden aussortiert, doch auch eine
                bloße Erwähnung kann noch als Wortmeldung zählen, etwa die Übergabe der Sitzungsleitung.
              </li>
              <li>
                <b>Themen sind Stichwort-Treffer</b>, keine inhaltliche Einordnung.
              </li>
              <li>
                Der <b>Fraktionsfilter</b> wirkt auf Wortmeldungen, Anträge und Störfeuer; Sitzungen und Abstimmungen
                werden nur auf die Wahlperioden der Fraktion eingeschränkt.
              </li>
            </List>
            <p>
              Der Code ist offen auf <Ext href={REPO}>GitHub</Ext>. Fehler gefunden? Hinweise gern als{' '}
              <Ext href={`${REPO}/issues`}>Issue</Ext>.
            </p>
          </Part>
        </div>
      </div>
    </>
  )
}
