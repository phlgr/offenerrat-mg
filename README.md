# Ratsmonitor Mönchengladbach

Interaktives Dashboard (React + TypeScript + TanStack Start + Recharts + shadcn/ui) zu den öffentlichen
Niederschriften des Rats der Stadt Mönchengladbach (2003–2026).

```bash
npm install
npm run dev      # Entwicklungsserver mit Server-Rendering, http://localhost:5180
npm run build    # rendert alle Seiten statisch nach dist/client
npm run preview  # liefert den Build lokal aus
```

### Statischer Build

`npm run build` rendert jede Seite vorab als HTML (TanStack Start, `prerender` in `vite.config.ts`):
Übersicht, `/mitglieder`, `/methodik`, jede Profilseite `/mitglied/<name>` und jede Fraktion `/fraktion/<name>`,
derzeit 198 Seiten. Der Crawler folgt dazu den Links ab `/`; neue Personen oder Fraktionen in den Daten
werden also automatisch mitgebaut. Jede Seite hat eigenen Titel und eine eigene Beschreibung für
Suchmaschinen und Link-Vorschauen und ist auch ohne JavaScript lesbar; im Browser übernimmt danach React.

Hochladen muss man nur den Ordner **`dist/client`**, ein Server-Prozess ist nicht nötig. Jede Seite liegt
als `<pfad>/index.html` vor, das können alle gängigen Webserver ohne Zusatzkonfiguration ausliefern.

Jeder Push auf `main` wird per GitHub Actions (`.github/workflows/pages.yml`) auf GitHub Pages veröffentlicht:
<https://phlgr.github.io/ratsmonitor-mg/>. Weil Pages die Seite unter `/ratsmonitor-mg/` ausliefert, baut der
Workflow mit `BASE_PATH=/ratsmonitor-mg/`; lokal bleibt der Pfad `/`.

Routen liegen dateibasiert in `src/routes/`; `src/routeTree.gen.ts` wird beim Start von `dev`/`build`
automatisch erzeugt.

## Daten neu erzeugen

Zwischenstände der Pipeline liegen in `work/`, je Gremium in `work/<kgrnr>/` (die Gremiumsnummer `__kgrnr` im
Ratsinformationssystem, z. B. `83` = Rat, `76` = Hauptausschuss). Welche Gremien gelesen werden, steht in
`scripts/gremien.py`: Rat und Ausschüsse, keine Bezirksvertretungen, Beiräte oder Aufsichtsräte.
Sitzungslisten, PDFs und Texte sind per `.gitignore` ausgeschlossen, nur `sessions.json` je Gremium ist eingecheckt.

Quelle: <https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi/si0041.asp?__kgrnr=83&__cwpall=1>

1. Sitzungslisten und öffentliche Niederschriften laden:
   `python3 scripts/fetch.py work` (alle Gremien) oder `python3 scripts/fetch.py work 83 76` (nur diese).
   Das Skript speichert je Gremium die Sitzungsliste (`list.html`, geparst nach `sessions.json`) und die aktuelle
   Mitgliederliste (`members.json`), lädt jede Niederschrift (`getfile.asp?id=…&type=do`) nach
   `pdfs/YYYY-MM-DD_<Sitzungsnr>.pdf` und wandelt sie mit `pdftotext -layout` nach `txt/…` um.
   Es kann jederzeit erneut laufen: geladen werden nur neue oder unter neuer Dokument-ID neu veröffentlichte
   Niederschriften (`fetched.json`); fällt ein Gremium aus, behält es seine bisherigen Daten.
2. `python3 scripts/build.py work` ausführen. Redner werden über die Anwesenheitsliste
   jeder Niederschrift Personen zugeordnet (`scripts/names.py`), Gleichnamige bleiben getrennt.
   In Ausschüssen zählen auch sachkundige Bürgerinnen und Bürger (sB). Ihre Fraktion stammt aus der Angabe im
   Protokoll, aus der Ausschussbesetzung in den Ratsprotokollen („Mitglieder (FDP): … sB Hölters“) oder, für die
   laufende Wahlperiode, aus der Mitgliederliste des Gremiums (`members.json`).
   Das Geschlecht ergibt sich aus der jüngsten Anrede (Ratsfrau/RF bzw. Ratsherr/RH) der Person.
   Zu jeder Wortmeldung und jedem Störfeuer-Ereignis wird die PDF-Seite gespeichert (Seitenumbrüche
   aus `pdftotext`), die App verlinkt damit die Niederschrift im Ratsinformationssystem.
3. `python3 scripts/export.py work/records.json src/data/rat.json` schreibt alle Gremien in den Datensatz der App;
   mit angehängten Nummern (`… 83 76`) nur diese.

Alle Werte sind per Textmuster extrahierte Näherungen; die ausführliche Methodik steht in der App unter `/methodik` (`src/pages/Methodik.tsx`).
Ändert sich eine Regel in `scripts/`, bitte dort mitpflegen.
