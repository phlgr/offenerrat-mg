# Ratsmonitor Mönchengladbach

Interaktives Dashboard (React + TypeScript + Vite + Recharts) zu den öffentlichen
Niederschriften des Rats der Stadt Mönchengladbach (2003–2026).

```bash
npm install
npm run dev      # Entwicklungsserver
npm run build    # erzeugt eine einzelne, eigenständige dist/index.html
```

## Daten neu erzeugen

Zwischenstände der Pipeline liegen in `work/` (PDFs und Texte sind per `.gitignore` ausgeschlossen).

Quelle: <https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi/si0041.asp?__kgrnr=83&__cwpall=1>

1. Sitzungsliste speichern als `work/rat.html` und parsen:
   `python3 scripts/parse.py work/rat.html work/sessions.json`
2. Niederschriften (`getfile.asp?id=…&type=do`) nach `work/pdfs/YYYY-MM-DD.pdf` laden
   und mit `pdftotext -layout` nach `work/txt/YYYY-MM-DD.txt` umwandeln.
3. `python3 scripts/build.py work` ausführen. Redner werden über die Anwesenheitsliste
   jeder Niederschrift Personen zugeordnet (`scripts/names.py`), Gleichnamige bleiben getrennt.
4. `python3 scripts/export.py work/records.json src/data/rat.json`

Alle Werte sind per Textmuster extrahierte Näherungen; siehe Abschnitt „Methodik“ in der App.
