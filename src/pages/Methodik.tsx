import type { ReactNode } from 'react'

import { Kpis } from '@/components/Shared'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DISRUPT_TYPES,
  GREMIEN,
  OUTCOMES,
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
const REPO = 'https://github.com/phlgr/ratsmonitor-mg'

const withMinutes = sessions.filter(s => s.hasMinutes).length
const sbCount = people.filter(p => p.ids.some(id => members[id].sb)).length
const withVote = new Set(votes.map(v => v[0]))
const withSpeech = new Set(speech.map(r => r[0]))
const minutesNoVote = sessions.filter((s, i) => s.hasMinutes && !withVote.has(i)).length
const minutesNoSpeech = sessions.filter((s, i) => s.hasMinutes && !withSpeech.has(i)).length
const disruptUnassigned = disrupt.filter(r => r[2] < 0 && r[3] < 0).length

/** per Gremium: sessions, sessions with public minutes, Wortmeldungen */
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
  ['laden', '1 · Laden'],
  ['text', '2 · Text aufbereiten'],
  ['gliederung', '3 · Beratungspunkte'],
  ['abstimmungen', '4 · Abstimmungen'],
  ['themen', '5 · Themen'],
  ['antraege', '6 · Anträge'],
  ['personen', '7 · Personen erkennen'],
  ['wortmeldungen', '8 · Wortmeldungen'],
  ['fraktion', '9 · Fraktion'],
  ['sb', '10 · Sachkundige Bürger*innen'],
  ['geschlecht', '11 · Geschlecht'],
  ['stoerfeuer', '12 · Störfeuer'],
  ['grenzen', 'Grenzen'],
  ['nachbauen', 'Selbst nachrechnen'],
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

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.8em] text-foreground">{children}</code>
}

function Example({ children }: { children: ReactNode }) {
  return (
    <blockquote className="border-l-2 pl-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground/80">
      {children}
    </blockquote>
  )
}

function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted-foreground/60">{children}</ul>
}

export function Methodik() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Methodik</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Woher die Daten stammen und wie aus jeder einzelnen Niederschrift Wortmeldungen, Themen, Anträge,
          Abstimmungsergebnisse und Störfeuer werden – Schritt für Schritt, mit allen Regeln und ihren Grenzen.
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
              Der Ratsmonitor liest die <b>öffentlichen Niederschriften</b> (Protokolle) des Rats der Stadt
              Mönchengladbach und von {GREMIEN.length - 1} Ausschüssen aus dem Ratsinformationssystem der Stadt. Die
              PDFs werden in Text umgewandelt und mit festen Textmustern ausgewertet: Wer wird bei einem
              Tagesordnungspunkt als Redner genannt, für welche Fraktion, wie ging die Abstimmung aus, welche Fraktion
              hat einen Antrag gestellt, wo gab es Zwischenrufe oder Geschäftsordnungsanträge.
            </p>
            <p>
              Es gibt <b>keine Korrekturen einzelner Einträge von Hand</b> und keine KI-Auswertung der Inhalte, nur
              allgemeine Regeln und eine kurze Liste von Namensvarianten (z.&nbsp;B. Ulla = Ursula). Jede Zahl lässt
              sich aus den Protokollen und dem offenen Quellcode nachrechnen; Wortmeldungen und Störfeuer verlinken
              direkt auf die Seite im Original-PDF. Weil Protokolle von Menschen verfasst werden und ihr Aufbau sich
              über 20 Jahre verändert hat, sind alle Werte <b>Näherungen</b>. Sie taugen gut für Vergleiche und Trends,
              nicht für Aussagen über eine einzelne Wortmeldung.
            </p>
            <p>
              Ausgewertet wird, was <b>im Protokoll steht</b>, nicht was in der Sitzung gesagt wurde. Eine Niederschrift
              ist eine Zusammenfassung: Wie ausführlich sie Redner nennt, entscheidet die Schriftführung.
            </p>
          </Part>

          <Part id="quelle" title="Quelle">
            <p>
              Alle Daten stammen aus dem öffentlichen{' '}
              <Ext href={`${RIS}/si0041.asp?__kgrnr=83&__cwpall=1`}>Ratsinformationssystem (RIS) Mönchengladbach</Ext>{' '}
              (SessionNet). Jedes Gremium hat dort eine feste Nummer (<Code>__kgrnr</Code>), die auch bei Umbenennungen
              erhalten bleibt. Gelesen werden drei Seitentypen:
            </p>
            <List>
              <li>
                <b>Sitzungsliste</b> <Code>si0041.asp?__kgrnr=…&amp;__cwpall=1</Code>: alle Sitzungen eines Gremiums
                über alle Wahlperioden mit Datum, Uhrzeit und den angehängten Dokumenten.
              </li>
              <li>
                <b>Niederschrift</b> <Code>getfile.asp?id=…&amp;type=do</Code>: das PDF des öffentlichen Protokolls. Als
                Niederschrift gilt das Dokument, dessen Bezeichnung „Niederschrift“ enthält, aber nicht „nicht“.
                Nichtöffentliche Teile werden nicht ausgewertet.
              </li>
              <li>
                <b>Mitgliederliste</b> <Code>kp0040.asp?__kgrnr=…</Code>: die aktuelle Besetzung mit Fraktion. Das RIS
                führt sie nur für die laufende Wahlperiode; sie dient nur als Rückfallebene für die Fraktion (siehe
                Schritt 9).
              </li>
            </List>
            <p>
              Ausgewertet werden der Rat und seine Ausschüsse. <b>Nicht</b> enthalten sind Bezirksvertretungen, Beiräte
              und Aufsichtsräte städtischer Gesellschaften, weil dort überwiegend Personen sitzen, die nicht dem Rat
              angehören. Sitzungen, die erst angekündigt sind, werden ignoriert.
            </p>
            <div className="-mx-1 overflow-x-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Gremium</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Nr.</TableHead>
                    <TableHead className="text-right hyphens-auto whitespace-normal">Sitzungen</TableHead>
                    <TableHead className="text-right hyphens-auto whitespace-normal">mit Protokoll</TableHead>
                    <TableHead className="text-right hyphens-auto whitespace-normal">Wortmeldungen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {perGremium.map(g => (
                    <TableRow key={g.kgrnr}>
                      <TableCell className="hyphens-auto whitespace-normal">
                        <a
                          href={`${RIS}/si0041.asp?__kgrnr=${g.kgrnr}&__cwpall=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground underline decoration-dotted underline-offset-4 hover:decoration-solid"
                        >
                          {g.name}
                        </a>
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{g.kgrnr}</TableCell>
                      <TableCell className="text-right tabular-nums">{nf.format(g.n)}</TableCell>
                      <TableCell className="text-right tabular-nums">{nf.format(g.prot)}</TableCell>
                      <TableCell className="text-right tabular-nums">{nf.format(g.speech)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs">
              Bei Sitzungen ohne Protokoll ist im RIS nur die Einladung oder gar kein Dokument abgelegt. Ausschüsse
              behalten ihre Nummer bei Umbenennung; angezeigt wird der heutige Name.
            </p>
          </Part>

          <Part id="laden" title="1 · Laden">
            <p>
              Ein Skript (<Code>scripts/fetch.ts</Code>) lädt je Gremium die Sitzungsliste und die Mitgliederliste und
              dann jede Niederschrift als PDF. Zwischen den Anfragen eines Gremiums liegt jeweils eine Sekunde Pause, um
              den Server der Stadt zu schonen. Bei jedem Lauf werden nur Protokolle geladen, die neu sind oder unter
              einer neuen Dokument-ID erneut veröffentlicht wurden. Fällt ein Gremium aus oder liefert das RIS plötzlich
              eine um mehr als 10&nbsp;% kürzere Sitzungsliste, bleiben dessen bisherige Daten unverändert.
            </p>
            <p>
              Jedes PDF wird mit <Code>pdftotext -layout</Code> (Poppler) in Text umgewandelt. Das Layout bleibt dabei
              grob erhalten, was wichtig ist, um die mehrspaltige Anwesenheitsliste am Anfang jedes Protokolls zu lesen.
              Gescannte Protokolle ohne Textebene liefern dabei kaum Text, zählen aber als „mit Protokoll“; in ihnen
              wird nichts erkannt.
            </p>
            <p>
              Aus der Sitzungsliste stammen außerdem das Datum und die Dokument-ID, über die jede Quelle in der App
              direkt verlinkt wird. Die <b>Dauer</b> einer Sitzung ergibt sich aus „Beginn“ und „Ende“ im Kopf der
              Niederschrift; nur ohne diese Angaben gelten die Uhrzeiten der Sitzungsliste. Die Liste nennt die geplante
              Anfangszeit und enthält Tippfehler (etwa 02:00 statt 17:00 Uhr), das Protokoll die tatsächliche. Endet
              eine Abendsitzung nach Mitternacht, wird das berücksichtigt.
            </p>
          </Part>

          <Part id="text" title="2 · Text aufbereiten">
            <p>Bevor Muster gesucht werden, wird der Text normalisiert:</p>
            <List>
              <li>
                Silbentrennungen am Zeilenende werden zusammengefügt („Bebauungs-⏎plan“ → „Bebauungsplan“),
                Bindestrich-Komposita bleiben erhalten („Jansen-⏎Winkeln“ → „Jansen-Winkeln“).
              </li>
              <li>Alleinstehende Seitenzahlen („Seite 12“) werden entfernt.</li>
              <li>Alle Zeilenumbrüche und Mehrfach-Leerzeichen werden zu einem Leerzeichen.</li>
            </List>
            <p>
              <Code>pdftotext</Code> trennt Seiten durch ein Seitenvorschub-Zeichen. Bevor normalisiert wird, merkt sich
              die Pipeline, an welcher Textposition jede Seite beginnt. So kann später zu jeder Wortmeldung und jedem
              Störfeuer die <b>PDF-Seite</b> gespeichert werden; die Links in der App öffnen das Original genau dort (
              <Code>#page=…</Code>).
            </p>
          </Part>

          <Part id="gliederung" title="3 · In Beratungspunkte zerlegen">
            <p>
              In den Mönchengladbacher Niederschriften folgt auf einen beschlossenen Tagesordnungspunkt in der Regel das
              Wort <b>„Abstimmungsergebnis“</b> mit dem Ergebnis. Der Text wird an jedem Vorkommen dieses Worts
              aufgeteilt (auch „Abstimmungsergebnisse“ oder im Fließtext). Jeder Abschnitt davor gilt als ein
              Beratungspunkt (Titel, Vorlage, Diskussion), der Anfang des nächsten Abschnitts enthält das Ergebnis.
            </p>
            <Example>
              {`5  Bebauungsplan Nr. … – Satzungsbeschluss
   RH Muster (CDU) erklärt, … RF Beispiel (SPD) weist darauf hin, …
Abstimmungsergebnis:
   Mehrheitlich beschlossen …`}
            </Example>
            <p>
              Der erste Abschnitt enthält zusätzlich Deckblatt, Anwesenheitsliste und Tagesordnung. Davon werden nur die
              letzten 3.000 Zeichen gelesen, damit Namen aus Anwesenheitsliste und Tagesordnung möglichst nicht als
              Wortmeldungen zählen. Ist der erste Beratungspunkt länger, fehlt sein Anfang. Als Titel eines Punkts
              gelten die ersten 200 Zeichen nach dem vorigen „Abstimmungsergebnis“ (beginnend also mit dessen
              Ergebnistext), beim ersten Punkt die letzten 1.200 Zeichen vor dem ersten.
            </p>
            <p>Daraus folgt, was dieser Schritt nicht leisten kann:</p>
            <List>
              <li>
                Ein „Beratungspunkt“ ist ein Textabschnitt, kein Tagesordnungspunkt. Ein Tagesordnungspunkt mit mehreren
                Abstimmungen zerfällt in mehrere Abschnitte; Punkte ohne Abstimmung verschmelzen mit dem folgenden.
              </li>
              <li>
                Was nach dem <b>letzten</b> „Abstimmungsergebnis“ eines Protokolls steht (etwa Mitteilungen, Anfragen,
                Punkte ohne Abstimmung), wird nicht auf Wortmeldungen, Anträge oder Störfeuer untersucht.
              </li>
              <li>
                Ein Protokoll ganz ohne das Wort liefert nur die Sitzungsdaten. {nf.format(minutesNoVote)} Sitzungen mit
                Protokoll haben kein einziges erkanntes Abstimmungsergebnis, {nf.format(minutesNoSpeech)} keine
                Wortmeldung.
              </li>
            </List>
          </Part>

          <Part id="abstimmungen" title="4 · Abstimmungsergebnisse">
            <p>
              Die ersten Zeichen nach „Abstimmungsergebnis“ werden in dieser Reihenfolge geprüft; die erste passende
              Regel gewinnt. Daraus entstehen {nf.format(votes.length)} Abstimmungsergebnisse.
            </p>
            <div className="-mx-1 overflow-x-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Ergebnis</TableHead>
                    <TableHead>Erkannt an</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(
                    [
                      ['Kenntnisnahme', '„Kenntnis“ in den ersten 60 Zeichen'],
                      ['Abgelehnt', '„abgelehnt“ oder „nicht beschlossen“ in den ersten 120 Zeichen'],
                      ['Einstimmig', '„einstimmig“ in den ersten 90 Zeichen'],
                      ['Mehrheitlich', '„Mehrheit“, „Ja-Stimmen“, „beschlossen“ oder „zugestimmt“ (120 Zeichen)'],
                      [
                        'Vertagt',
                        '„vertagt“, „zurückgestellt“, „zurückgezogen“, „verwiesen“, „abgesetzt“, „geschoben“ (120 Zeichen)',
                      ],
                      ['Sonstiges', 'nichts davon'],
                    ] as const
                  ).map(([o, r]) => (
                    <TableRow key={o}>
                      <TableCell className="font-medium text-foreground">{o}</TableCell>
                      <TableCell className="whitespace-normal">{r}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs">
              Kategorien in der App: {OUTCOMES.join(', ')}. Wie die einzelnen Fraktionen abgestimmt haben, wird nicht
              ausgewertet.
            </p>
          </Part>

          <Part id="themen" title="5 · Themen">
            <p>
              Jeder Abschnitt bekommt genau ein Thema aus {TOPICS.length - 1} Feldern (plus „Sonstiges“). Dafür gibt es
              je Thema eine Liste von Wortstämmen, etwa <i>haushalt, steuer, gebühr, kredit</i> für „Haushalt &amp;
              Finanzen“ oder <i>kita, jugend, kinder, familie</i> für „Kinder, Jugend &amp; Familie“.
            </p>
            <List>
              <li>
                Zuerst wird nur der <b>Titel</b> des Punkts gezählt; das Thema mit den meisten Treffern gewinnt.
              </li>
              <li>
                Ohne Treffer im Titel werden die ersten 2.500 Zeichen des Abschnitts gezählt; hier braucht es mindestens
                drei Treffer, sonst bleibt der Punkt „Sonstiges“.
              </li>
              <li>
                Floskeln, die in fast jeder Vorlage stehen („finanzielle Auswirkungen“, „Haushaltsmittel“, „Ausschuss
                für …“, „Berichterstattung: …“), werden vorher entfernt, damit nicht alles bei Finanzen landet.
              </li>
            </List>
            <p>Dazu kommt das Fachgebiet der Ausschüsse:</p>
            <List>
              <li>
                <b>In einem Fachausschuss</b> (etwa Schule, Kultur, Soziales, Planung) entscheidet sein Fachgebiet bei
                Gleichstand zwischen Themen. Ohne Stichwort-Treffer erhält der Punkt dieses Fachgebiet statt
                „Sonstiges“, bei zwei Fachgebieten das, zu dem der Text mehr Treffer hat.
              </li>
              <li>
                <b>Im Rat und in Ausschüssen ohne eigenes Fachgebiet</b> (Haupt-, Finanz-, Vergabe-, Rechnungsprüfungs-
                und Beschwerdeausschuss) sucht die Pipeline die Empfehlungskette („Der Ausschuss für Soziales … und der
                Hauptausschuss empfehlen, der Rat beschließt …“). Nennt sie einen Fachausschuss, gibt der erste genannte
                das Thema vor, auch gegen einen Stichwort-Treffer. Wahlen, Besetzungen und Formalia bleiben bei „Rat,
                Gremien &amp; Personal“.
              </li>
              <li>Frühere Namen der Fachausschüsse werden mit erkannt (z.&nbsp;B. „Planungs- und Bauausschuss“).</li>
              <li>
                Für Abstimmungsergebnisse und Anträge übernimmt ein sehr kurzer Abschnitt (unter 400 Zeichen) das Thema
                des vorigen Punkts. Wortmeldungen und Störfeuer nutzen immer das eigene Thema ihres Abschnitts.
              </li>
            </List>
            <p className="text-xs">Themen: {TOPICS.join(' · ')}.</p>
          </Part>

          <Part id="antraege" title="6 · Anträge">
            <p>
              Ein Fraktionsantrag wird erkannt, wenn in den ersten 1.500 Zeichen eines Beratungspunkts die Formulierung{' '}
              <b>„Antrag der/des/von … vom TT.MM.JJJJ“</b> steht. Gelesen wird nur die erste solche Stelle je Punkt. Aus
              dem Teil zwischen „Antrag der“ und „vom“ werden die Fraktionen gelesen; gemeinsame Anträge zählen für jede
              beteiligte Fraktion. Gleiche Fraktionen mit gleichem Antragsdatum zählen je Sitzung einmal; es gilt das
              Ergebnis der ersten Nennung. So ergeben sich {nf.format(motions.length)} Anträge.
            </p>
            <Example>Antrag der Fraktionen CDU und SPD vom TT.MM.JJJJ …</Example>
            <p>
              Das Ergebnis ist das Abstimmungsergebnis des Punkts (Schritt 4). Die <b>Erfolgsquote</b> ist der Anteil
              „einstimmig“ oder „mehrheitlich“ an allen entschiedenen Anträgen (einstimmig, mehrheitlich, abgelehnt);
              vertagte, zur Kenntnis genommene und nicht erkannte Ergebnisse zählen nicht mit. Anträge der Verwaltung,
              Anfragen und Anregungen von Bürgerinnen und Bürgern sind nicht erfasst.
            </p>
          </Part>

          <Part id="personen" title="7 · Personen erkennen">
            <p>
              Redner stehen in den Protokollen fast immer mit Anrede und Nachnamen, oft mit Fraktion, in sehr
              unterschiedlicher Schreibweise:
            </p>
            <Example>
              {`RH Schmitz, Willi (CDU)    RF U. Schmitz    Ratsfrau Dr. Muster, SPD,
Bgm. Beispiel    sB Hölters (FDP)    sachkundige Bürgerin Muster`}
            </Example>
            <p>
              Erkannt werden die Anreden <b>RH/Rh./Ratsherr, RF/Rf./Ratsfrau, Bürgermeister/in, Bgm.</b> sowie{' '}
              <b>sB/SB/s.&nbsp;B./sachkundige/r Bürger/in</b>. Nennungen nur mit „Herr“/„Frau“, „Ratsmitglied“ oder
              einer Funktion („Fraktionsvorsitzender X“) werden nie erkannt, auch nicht bei Ratsmitgliedern. Wer gemeint
              ist, entscheidet die <b>Anwesenheitsliste</b> am Anfang der Niederschriften. Erkannt werden nur Personen,
              die in mindestens einer Anwesenheitsliste stehen:
            </p>
            <List>
              <li>
                Aus jeder Anwesenheitsliste werden Vor- und Nachnamen gelesen. Personen werden als „Vorname Nachname“
                geführt; Schreibvarianten (Mevißen/Mevissen, Ulla/Ursula, Laws → Kunkel-Laws nach Heirat) werden
                zusammengeführt, aber nur, wenn die beiden Varianten nie gleichzeitig in einer Liste stehen.{' '}
                <b>Gleichnamige</b> wie Michael, Simon und Willi Schmitz bleiben über den Vornamen getrennt. Zwei
                Personen mit gleichem Vor- und Nachnamen aus verschiedenen Jahrzehnten fallen dagegen zu einer zusammen.
              </li>
              <li>
                Gesucht wird zuerst ein Treffer, bei dem auch Vorname oder Initialen passen: unter den Anwesenden dieser
                Sitzung, dann in der Wahlperiode, dann in den beiden benachbarten. Erst danach zählt der erste Treffer
                nur über den Nachnamen oder eine sehr ähnliche Schreibweise, in derselben Reihenfolge.
              </li>
              <li>
                Passen mehrere Personen, entscheiden nacheinander Vorname bzw. Initialen, Doktortitel, das Geschlecht
                der Anrede und die genannte Fraktion. Bleibt es mehrdeutig, wird die Nennung <b>verworfen</b> statt
                geraten.
              </li>
              <li>
                Ausnahme: Ein einzelner Nachname mit Fraktionsangabe, der so nirgends vorkommt, wird nur zugeordnet,
                wenn es über alle Jahre genau eine Person mit diesem Nachnamen gibt oder genau ein Anwesender fast
                gleich heißt („Paul“ statt „Pauls“). Personen, die nur über einen Nachnamen bekannt wären, werden nie
                neu angelegt.
              </li>
            </List>
            <p>
              Die Verwaltung (Oberbürgermeister/in, Beigeordnete, Fachbereichsleitungen) wird nicht gezählt, nur
              Mitglieder des Rats und sachkundige Bürger*innen.
            </p>
          </Part>

          <Part id="wortmeldungen" title="8 · Wortmeldung oder nicht?">
            <p>
              Namen stehen nicht nur bei Redebeiträgen, sondern auch in Anwesenheitslisten, Ausschussbesetzungen,
              Wahlergebnissen oder Befangenheitserklärungen. Grundsätzlich zählt jede Nennung einer Person in einem
              Beratungspunkt als <b>Wortmeldung</b>, typischerweise „RH X erklärt …“ oder eine <b>Rednerliste</b> wie
              „Diskussionsteilnehmer: RH A (CDU), RF B (SPD), RH C (Grüne)“ (ebenso „Wortmeldungen“, „Redner“, „Es
              sprechen“, „beteiligen sich“, „Zu Punkt 3:“). Ausgenommen sind:
            </p>
            <List>
              <li>
                Ketten von drei oder mehr Namen ohne eine solche Überschrift (höchstens 400 Zeichen davor, ohne Verb wie
                „erklärt“ dazwischen), denn das sind Listen, keine Reden;
              </li>
              <li>
                außerhalb von Rednerlisten Namen direkt nach „Mitglied“, „Stellvertreter“, „anstelle“, „für“, „neu“,
                „gewählt“, „benannt“, „vorgeschlagen“, „Anwesend“, „Entschuldigt“ u.&nbsp;ä.;
              </li>
              <li>
                außerhalb von Rednerlisten Namen, auf die kurz danach „nimmt nicht teil“, „befangen“, „… Stimmen“,
                „gewählt“, „benannt“, „bestellt“ oder „entsandt“ folgt.
              </li>
            </List>
            <p>
              Eine Person zählt <b>pro Abschnitt (Schritt 3) höchstens einmal</b>, egal wie oft sie dort genannt wird.
              Eine Wortmeldung heißt also ungefähr: „wird bei diesem Beratungspunkt im Protokoll genannt“. Länge und
              Inhalt des Beitrags werden nicht bewertet.
            </p>
          </Part>

          <Part id="fraktion" title="9 · Fraktion">
            <p>
              Jede Wortmeldung wird der Fraktion zugeordnet, der die Person <b>am Tag der Sitzung</b> angehörte, so wie
              die Protokolle es belegen. Dafür sammelt die Pipeline in einem ersten Durchlauf über den gesamten Text
              aller Protokolle (auch Teile, die für Wortmeldungen übersprungen werden) jede Fraktionsangabe direkt
              hinter einem Namen („(CDU)“ oder „, CDU,“) – nur bei Nennungen, die schon am Namen eindeutig sind. Daraus
              entsteht je Person eine Zeitleiste:
            </p>
            <List>
              <li>
                Gilt innerhalb einer Wahlperiode zuvor und danach dieselbe Fraktion, ist eine einzelne abweichende
                Angabe dazwischen ein Tippfehler und wird ignoriert.
              </li>
              <li>
                Echte <b>Wechsel</b> bleiben erhalten (z.&nbsp;B. Gutowski: Piraten → FDP im Dezember 2016).
              </li>
              <li>
                Gibt es in einer Wahlperiode gar keine Angabe, gilt die nächstgelegene Wahlperiode mit Angabe (bei
                gleichem Abstand die frühere). Ausgeschlossen sind Fraktionen, die damals noch nicht im Rat saßen: Die
                Pipeline lässt AfD und Piraten erst ab Wahlperiode IX (2014) zu, Volt ab X (2020).
              </li>
              <li>
                Gibt es für die Person überhaupt keine Angabe, zählt die Fraktion, die bei dieser Nennung selbst steht;
                für die laufende Wahlperiode zuletzt die aktuelle Mitgliederliste im RIS.
              </li>
              <li>
                Bleibt die Fraktion unbekannt, fällt die Wortmeldung aus der Auswertung heraus, statt geraten zu werden.
              </li>
            </List>
            <p>
              Fraktionen werden über ihre Schreibweisen erkannt (z.&nbsp;B. „GRÜNE“, „Bündnis 90“, „Die Linke“,
              „LiNKE“). <b>„Andere“</b> fasst Fraktionslose und Kleingruppen wie LiLo, ALFA, LKR oder Bündnis
              Deutschland zusammen. Steht neben „fraktionslos“ o.&nbsp;ä. eine weitere Partei, zählt diese. Stehen FDP
              und Volt gemeinsam da, zählt FDP.
            </p>
            <p>
              <b>Wahlperioden</b> beginnen mit dem Monat der konstituierenden Ratssitzung: VII ab Oktober 2004, VIII ab
              November 2009, IX ab Juli 2014, X ab November 2020, XI ab November 2025. Ältere Sitzungen gehören zu VI.
            </p>
            <p>
              <b>Der Rat heute</b> (Seite „Mitglieder“) zeigt die aktuelle Mitgliederliste des Rats im RIS: alle
              Ratsmitglieder und Bürgermeister mit ihrer Fraktion dort, dazu der Oberbürgermeister; Verwaltung und
              Schriftführung zählen nicht. Die Namen werden wie oben den Personen aus den Protokollen zugeordnet. Der{' '}
              <b>Redeanteil</b> daneben ist der Anteil an allen Wortmeldungen in Ratssitzungen (ohne Ausschüsse) der
              laufenden Wahlperiode. „Neu“ heißt: keine Wortmeldung vor dieser Wahlperiode, in Rat oder Ausschüssen.
            </p>
            <p>
              Die Liste der <b>Fraktionswechsel</b> nimmt die Zeitleiste von oben: Eine Person steht dort, wenn sie
              nacheinander für verschiedene Fraktionen spricht, jeweils in mindestens zwei Sitzungen und ohne zeitliche
              Überschneidung. Eine einzelne Sitzung unter anderer Fraktion inmitten einer langen Zeit ist fast immer
              eine Fehlzuordnung und zählt nicht.
            </p>
          </Part>

          <Part id="sb" title="10 · Sachkundige Bürgerinnen und Bürger">
            <p>
              Sachkundige Bürger*innen (sB) sitzen für eine Fraktion in Ausschüssen, gehören aber nicht dem Rat an. In
              den Anwesenheitslisten der Ausschüsse stehen sie meist als „Herr/Frau X“ ohne Ratstitel. Die Pipeline
              führt sie deshalb als eigene Gruppe, die nur in Ausschüssen gesucht wird. Eine Wortmeldung wird nur
              erkannt, wenn das Protokoll die Person dort als „sB“ oder „sachkundige/r Bürger/in“ bezeichnet; „Herr X“
              allein reicht nicht. Wer jemals als Ratsmitglied geführt wurde, zählt als Ratsmitglied;{' '}
              {nf.format(sbCount)} Personen sind als sB markiert.
            </p>
            <p>
              Ihre Fraktion entsteht wie bei Ratsmitgliedern aus einer Zeitleiste (Schritt 9). Sie speist sich aus zwei
              Quellen:
            </p>
            <List>
              <li>der Angabe im Ausschussprotokoll selbst („sB Hölters (FDP)“),</li>
              <li>
                der Ausschussbesetzung in den Ratsprotokollen, wo Sitze unter der Fraktion aufgelistet werden
                („Mitglieder (FDP): RH Baus, sB Hölters“). Diese Nennungen im Rat zählen nie als Wortmeldung.
              </li>
            </List>
            <p>Ersatzweise gilt für die laufende Wahlperiode die aktuelle Mitgliederliste des Ausschusses im RIS.</p>
          </Part>

          <Part id="geschlecht" title="11 · Geschlecht">
            <p>
              Das Geschlecht ergibt sich aus der Anrede im Protokoll: Ratsfrau/RF/Bürgermeisterin bzw.
              Ratsherr/RH/Bürgermeister; bei sachkundigen Bürger*innen auch aus „sachkundige Bürgerin“/„sachkundiger
              Bürger“, ersatzweise aus „Herr“/„Frau“ in der Anwesenheitsliste. „Bgm.“ wird dafür nicht gewertet.
            </p>
            <p>
              Maßgeblich ist die <b>jüngste</b> Sitzung mit eindeutiger Mehrheit, nicht die häufigste Anrede über alle
              Jahre. So erscheinen alle Personen durchgehend mit ihrem aktuellen Geschlecht. Ohne verwertbare Anrede
              bleibt das Geschlecht unbekannt.
            </p>
            <p>
              Der Geschlechterfilter wirkt nur auf zusammengefasste Wortmeldungen; Anträge, Abstimmungen und Störfeuer
              ignoriert er. Listen einzelner Personen ändern sich mit dem Filter nicht, damit sich daraus nicht das
              Geschlecht einzelner Personen ablesen lässt.
            </p>
          </Part>

          <Part id="stoerfeuer" title="12 · Störfeuer">
            <p>
              Als „Störfeuer“ zählen Verfahrensereignisse abseits des normalen Ablaufs. Gesucht wird in jedem Abschnitt
              (außer dem Text nach dem letzten Abstimmungsergebnis) nach festen Formulierungen, Groß- und
              Kleinschreibung egal:
            </p>
            <div className="-mx-1 overflow-x-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Ereignis</TableHead>
                    <TableHead>Erkannt an</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(
                    [
                      [DISRUPT_TYPES[0], '„Geschäftsordnungsantrag“, „zur Geschäftsordnung“'],
                      [DISRUPT_TYPES[1], '„beantragt getrennte/geheime/namentliche Abstimmung“ (und umgekehrt)'],
                      [DISRUPT_TYPES[2], '„persönliche Erklärung“'],
                      [DISRUPT_TYPES[3], '„Zwischenruf“'],
                      [DISRUPT_TYPES[4], '„Ordnungsruf“'],
                    ] as const
                  ).map(([t, r]) => (
                    <TableRow key={t}>
                      <TableCell className="font-medium hyphens-auto whitespace-normal text-foreground">{t}</TableCell>
                      <TableCell className="whitespace-normal">{r}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p>
              Zugeordnet wird die Person mit bekannter Fraktion, deren Name dem Treffer am nächsten steht (Suchfenster
              220 Zeichen davor bis 60 Zeichen nach dem Treffer). Anders als bei Wortmeldungen zählen hier auch Namen in
              Listen. Sonst zählt das Ereignis nur für eine Fraktion, wenn etwa 70 Zeichen davor bis 80 Zeichen danach
              genau eine genannt ist. {nf.format(disruptUnassigned)} Ereignisse bleiben ohne Person und Fraktion; bei
              gesetztem Fraktionsfilter fallen sie weg. Je Sitzung, Art und Person zählt ein Ereignis einmal; Ereignisse
              ohne Person zählen jedes Mal. Insgesamt sind es {nf.format(disrupt.length)}.
            </p>
          </Part>

          <Part id="grenzen" title="Grenzen">
            <List>
              <li>
                <b>Protokollstil statt Redeverhalten.</b> Wie ausführlich Redner genannt werden, schwankt zwischen
                Jahren, Gremien und Schriftführungen. Werte einzelner Jahre oder Gremien sind nur grob vergleichbar.
              </li>
              <li>
                <b>Konstituierende Sitzungen</b> (2004, 2009, 2014, 2025) haben viele Wahl-Tagesordnungspunkte mit
                eigener Rednerliste und sind die Ratssitzungen mit den meisten Wortmeldungen. Für die konstituierende
                Sitzung 2020 gibt es kein öffentliches Protokoll.
              </li>
              <li>
                <b>Fehlende Protokolle.</b> {nf.format(sessions.length - withMinutes)} Sitzungen haben keine öffentliche
                Niederschrift im RIS und fehlen bei Wortmeldungen, Anträgen und Abstimmungen. Dazu kommen Protokolle
                ohne „Abstimmungsergebnis“ (Schritt 3).
              </li>
              <li>
                <b>Lieber weglassen als raten.</b> Mehrdeutige Namen und Wortmeldungen ohne bekannte Fraktion werden
                verworfen.
              </li>
              <li>
                <b>Nennung ist nicht Rede.</b> Auch eine bloße Erwähnung („auf Nachfrage von RH X“) zählt als
                Wortmeldung, wenn keine der Ausnahmen aus Schritt 8 greift.
              </li>
              <li>
                <b>Themen sind Stichwort-Treffer</b>, keine inhaltliche Einordnung. Ein Punkt hat genau ein Thema, auch
                wenn er mehrere berührt.
              </li>
              <li>
                <b>Abstimmungsergebnisse</b> hängen davon ab, dass auf „Abstimmungsergebnis“ eine erkennbare
                Formulierung folgt; ungewöhnlich formulierte Ergebnisse landen bei „Sonstiges“.
              </li>
              <li>
                Der <b>Fraktionsfilter</b> wirkt auf Wortmeldungen, Anträge und Störfeuer; Sitzungen und
                Abstimmungsergebnisse werden nur auf die Wahlperioden eingeschränkt, in denen die Fraktion in den Daten
                vorkommt.
              </li>
            </List>
            <p>
              Fehler gefunden? Jede Wortmeldung in der App verlinkt auf die Protokollseite, auf der sie erkannt wurde.
              Hinweise gern als <Ext href={`${REPO}/issues`}>Issue auf GitHub</Ext>.
            </p>
          </Part>

          <Part id="nachbauen" title="Selbst nachrechnen">
            <p>
              Der gesamte Code ist offen: <Ext href={REPO}>github.com/phlgr/ratsmonitor-mg</Ext>. Die Pipeline braucht
              <Ext href="https://bun.sh">Bun</Ext> und Poppler (<Code>pdftotext</Code>); nach <Code>bun install</Code>:
            </p>
            <Example>
              {`bun scripts/fetch.ts work      # Sitzungslisten + Niederschriften laden
bun scripts/build.ts work      # Personen, Wortmeldungen, Themen, …
bun scripts/export.ts work/records.json src/data/rat.json`}
            </Example>
            <List>
              <li>
                <Code>scripts/gremien.ts</Code> – welche Gremien gelesen werden
              </li>
              <li>
                <Code>scripts/fetch.ts</Code>, <Code>scripts/parse.ts</Code> – Laden aus dem RIS (Schritt 1)
              </li>
              <li>
                <Code>scripts/names.ts</Code> – Anwesenheitslisten und Namenszuordnung (Schritt 7)
              </li>
              <li>
                <Code>scripts/build.ts</Code> – alle übrigen Regeln (Schritte 2–6, 8–12)
              </li>
              <li>
                <Code>scripts/export.ts</Code> – kompakter Datensatz für die App
              </li>
            </List>
          </Part>
        </div>
      </div>
    </>
  )
}
