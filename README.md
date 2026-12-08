# Offener Rat Mönchengladbach

Interaktives Dashboard (React + TypeScript + TanStack Start + Recharts + shadcn/ui) zu den öffentlichen
Niederschriften des Rats der Stadt Mönchengladbach (2003–2026).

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
Übersicht, `/mitglieder`, `/methodik`, jede Profilseite `/mitglied/<name>` und jede Fraktion `/fraktion/<name>`,
derzeit 198 Seiten. Der Crawler folgt dazu den Links ab `/`; neue Personen oder Fraktionen in den Daten
werden also automatisch mitgebaut. Jede Seite hat eigenen Titel und eine eigene Beschreibung für
Suchmaschinen und Link-Vorschauen und ist auch ohne JavaScript lesbar; im Browser übernimmt danach React.

Hochladen muss man nur den Ordner **`dist/client`**, ein Server-Prozess ist nicht nötig. Jede Seite liegt
als `<pfad>/index.html` vor, das können alle gängigen Webserver ohne Zusatzkonfiguration ausliefern.

Jeder Push auf `main` wird per GitHub Actions (`.github/workflows/pages.yml`) auf GitHub Pages veröffentlicht:
<https://offenerrat.de/>. Die Domain steht in `public/CNAME`; im DNS zeigen die A-/AAAA-Records von
`offenerrat.de` auf GitHub Pages und `www.offenerrat.de` ist ein CNAME auf `phlgr.github.io`.

Routen liegen dateibasiert in `src/routes/`; `src/routeTree.gen.ts` wird beim Start von `dev`/`build`
automatisch erzeugt.

## Daten neu erzeugen

Die Pipeline besteht aus TypeScript-Skripten in `scripts/`, die direkt mit Bun laufen. Zum Laden der Niederschriften
braucht sie `pdftotext` aus poppler (`brew install poppler` bzw. `apt install poppler-utils`).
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
   Es kann jederzeit erneut laufen: geladen werden nur neue oder unter neuer Dokument-ID neu veröffentlichte
   Niederschriften (`fetched.json`); fällt ein Gremium aus, behält es seine bisherigen Daten.
2. `bun scripts/build.ts work` (`bun run data:build`) ausführen. Redner werden über die Anwesenheitsliste
   jeder Niederschrift Personen zugeordnet (`scripts/names.ts`), Gleichnamige bleiben getrennt.
   In Ausschüssen zählen auch sachkundige Bürgerinnen und Bürger (sB). Ihre Fraktion stammt aus der Angabe im
   Protokoll, aus der Ausschussbesetzung in den Ratsprotokollen („Mitglieder (FDP): … sB Hölters“) oder, für die
   laufende Wahlperiode, aus der Mitgliederliste des Gremiums (`members.json`).
   Ratsmitglieder ohne Wortmeldung kommen aus den Anwesenheitslisten der Ratssitzungen dazu (`silent`), sofern
   ihre Fraktion bekannt ist, damit auch sie eine Profilseite bekommen.
   Das Geschlecht ergibt sich aus der jüngsten Anrede (Ratsfrau/RF bzw. Ratsherr/RH) der Person.
   Zu jeder Wortmeldung und jedem Störfeuer-Ereignis wird die PDF-Seite gespeichert (Seitenumbrüche
   aus `pdftotext`), die App verlinkt damit die Niederschrift im Ratsinformationssystem.
3. `bun scripts/export.ts work/records.json src/data/rat.json` (`bun run data:export`) schreibt alle Gremien in den Datensatz der App;
   mit angehängten Nummern (`… 83 76`) nur diese.
4. `bun run og` rendert das Vorschaubild für geteilte Links (`public/og.png`, 1200×630) mit dem aktuellen Datenstand neu
   (einmalig `bunx playwright install chromium-headless-shell`).

Alle Werte sind per Textmuster extrahierte Näherungen; die ausführliche Methodik steht in der App unter `/methodik` (`src/pages/Methodik.tsx`).
Ändert sich eine Regel in `scripts/`, bitte dort mitpflegen.
