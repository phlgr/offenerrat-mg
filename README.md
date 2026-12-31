# Offener Rat Mönchengladbach

Offener Rat wertet die öffentlichen Niederschriften des Rats der Stadt Mönchengladbach und seiner Ausschüsse seit
2003 aus. Die Seite zeigt je Fraktion und Person, wer wie oft spricht, zu welchen Themen und mit welchen Anträgen:
<https://offenerrat.de/>. Gebaut mit React, TypeScript, TanStack Start, Recharts und shadcn/ui.

Alles läuft mit [Bun](https://bun.sh); die Version steht in `mise.toml`.

```bash
mise install     # installiert Bun in der Version aus mise.toml (oder Bun selbst installieren)
bun install
bun run dev      # Entwicklungsserver mit Server-Rendering, http://localhost:5180
bun run build    # rendert alle Seiten statisch nach dist/client
bun run preview  # liefert den Build lokal aus
```

### Statischer Build

`bun run build` rendert jede Seite vorab als HTML (TanStack Start, `prerender` in `vite.config.ts`):
Übersicht, `/mitglieder`, `/antraege`, `/methodik`, jede Profilseite `/mitglied/<name>` und jede Fraktion `/fraktion/<name>`.
Der Crawler folgt dazu den Links ab `/`, neue Personen oder Fraktionen in den Daten landen also ohne
weitere Konfiguration im Build. Jede Seite hat einen eigenen Titel und eine eigene Beschreibung für
Suchmaschinen und Link-Vorschauen. Sie ist auch ohne JavaScript lesbar, im Browser übernimmt danach React.

Hochladen muss man nur den Ordner **`dist/client`**, ein Server-Prozess ist nicht nötig. Jede Seite liegt
als `<pfad>/index.html` vor, das können alle gängigen Webserver ohne Zusatzkonfiguration ausliefern.

GitHub Actions (`.github/workflows/pages.yml`) veröffentlicht jeden Push auf `main` auf GitHub Pages:
<https://offenerrat.de/>. Die Domain steht in `public/CNAME`; im DNS zeigen die A-/AAAA-Records von
`offenerrat.de` auf GitHub Pages und `www.offenerrat.de` ist ein CNAME auf `phlgr.github.io`.

Routen liegen dateibasiert in `src/routes/`. TanStack Router erzeugt `src/routeTree.gen.ts` beim Start von
`dev` und `build`.

## Daten neu erzeugen

Die Pipeline besteht aus TypeScript-Skripten in `scripts/`, die direkt mit Bun laufen. Zum Laden der Niederschriften
braucht sie `pdftotext` aus poppler (`brew install poppler` oder `apt install poppler-utils`).
`bun run data` führt alle drei Schritte nacheinander für alle Gremien aus.

Zwischenstände der Pipeline liegen in `work/`, je Gremium in `work/<kgrnr>/` (die Gremiumsnummer `__kgrnr` im
Ratsinformationssystem, z. B. `83` = Rat, `76` = Hauptausschuss). Welche Gremien gelesen werden, steht in
`scripts/gremien.ts`: Rat und Ausschüsse, keine Bezirksvertretungen, Beiräte oder Aufsichtsräte.
Sitzungslisten, PDFs und Texte sind per `.gitignore` ausgeschlossen, nur `sessions.json` je Gremium ist eingecheckt.

Quelle: <https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi/si0041.asp?__kgrnr=83&__cwpall=1>

1. Sitzungslisten und öffentliche Niederschriften laden:
   `bun scripts/fetch.ts work` (alle Gremien, auch `bun run data:fetch`) oder `bun scripts/fetch.ts work 83 76` (nur diese).
   Das Skript speichert je Gremium die Sitzungsliste (`list.html`, geparst nach `sessions.json`) und die aktuelle
   Mitgliederliste (`members.json`), lädt jede Niederschrift (`getfile.asp?id=…&type=do`) nach
   `pdfs/YYYY-MM-DD_<Sitzungsnr>.pdf` und wandelt sie mit `pdftotext -layout` nach `txt/…` um.
   Außerdem speichert es die Tagesordnung jeder vergangenen Sitzung (`si0057.asp`), geparst nach
   `agenda/YYYY-MM-DD_<Sitzungsnr>.json`: öffentliche Tagesordnungspunkte mit amtlichem Titel, Beschluss und Vorlage.
   Bereits geladene Tagesordnungen werden nur erneut geladen, solange ihnen jüngst (bis ein Jahr) noch Beschlüsse fehlen.
   Es kann jederzeit erneut laufen: geladen werden nur neue oder unter neuer Dokument-ID neu veröffentlichte
   Niederschriften (`fetched.json`); fällt ein Gremium aus, behält es seine bisherigen Daten.
   Nach 5 gescheiterten Adressen fragt es den Server in diesem Lauf nicht weiter an.
2. `bun scripts/build.ts work` (`bun run data:build`) ausführen. Das Skript ordnet Redner über die
   Anwesenheitsliste jeder Niederschrift Personen zu (`scripts/names.ts`), Gleichnamige bleiben getrennt.
   In Ausschüssen zählen auch sachkundige Bürgerinnen und Bürger (sB). Ihre Fraktion stammt aus der Angabe im
   Protokoll, aus der Ausschussbesetzung in den Ratsprotokollen („Mitglieder (FDP): … sB Hölters“) oder, für die
   laufende Wahlperiode, aus der Mitgliederliste des Gremiums (`members.json`).
   Ratsmitglieder ohne erfasste Wortmeldung kommen aus den Anwesenheitslisten der Ratssitzungen dazu (`silent`), sofern
   ihre Fraktion bekannt ist, damit auch sie eine Profilseite bekommen.
   Das Geschlecht ergibt sich aus der jüngsten Anrede (Ratsfrau/RF bzw. Ratsherr/RH) der Person.
   Fraktionsanträge kommen, wo es sie gibt, aus den Tagesordnungen (amtlicher Titel, Beschluss, Vorlage), sonst aus
   den Niederschriften; `export.ts` schreibt Titel, Seiten und Vorlagen nach `src/data/antraege.json`, das nur die
   Seite `/antraege` lädt.
   Für jede Wortmeldung und jedes Störfeuer-Ereignis speichert es die PDF-Seite (Seitenumbrüche aus
   `pdftotext`), damit die App auf genau diese Seite der Niederschrift im Ratsinformationssystem verlinkt.
3. `bun scripts/export.ts work/records.json src/data/rat.json` (`bun run data:export`) schreibt alle Gremien in den Datensatz der App;
   mit angehängten Nummern (`… 83 76`) nur diese.
4. `bun run og` rendert das Vorschaubild für geteilte Links (`public/og.png`, 1200×630) mit dem aktuellen Datenstand neu
   (einmalig `bunx playwright install chromium-headless-shell`).

Alle Werte sind per Textmuster extrahierte Näherungen; die ausführliche Methodik steht in der App unter `/methodik` (`src/pages/Methodik.tsx`).
Ändert sich eine Regel in `scripts/`, bitte dort mitpflegen.
