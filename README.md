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
Übersicht, `/mitglieder`, jede Profilseite `/mitglied/<name>` und jede Fraktion `/fraktion/<name>`,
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

Zwischenstände der Pipeline liegen in `work/` (Sitzungsliste, PDFs und Texte sind per `.gitignore` ausgeschlossen).

Quelle: <https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi/si0041.asp?__kgrnr=83&__cwpall=1>

1. Sitzungsliste speichern als `work/rat.html` und parsen:
   `python3 scripts/parse.py work/rat.html work/sessions.json`
2. Niederschriften (`getfile.asp?id=…&type=do`) nach `work/pdfs/YYYY-MM-DD.pdf` laden
   und mit `pdftotext -layout` nach `work/txt/YYYY-MM-DD.txt` umwandeln.
3. `python3 scripts/build.py work` ausführen. Redner werden über die Anwesenheitsliste
   jeder Niederschrift Personen zugeordnet (`scripts/names.py`), Gleichnamige bleiben getrennt.
   Das Geschlecht ergibt sich aus der jüngsten Anrede (Ratsfrau/RF bzw. Ratsherr/RH) der Person.
   Zu jeder Wortmeldung und jedem Störfeuer-Ereignis wird die PDF-Seite gespeichert (Seitenumbrüche
   aus `pdftotext`), die App verlinkt damit die Niederschrift im Ratsinformationssystem.
4. `python3 scripts/export.py work/records.json src/data/rat.json`

Alle Werte sind per Textmuster extrahierte Näherungen; siehe Abschnitt „Methodik“ in der App.
