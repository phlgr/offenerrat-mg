import { expect, test } from 'bun:test'

import { type Ref, silent, speaking } from '../scripts/speaking'

// Excerpts from the minutes with every recognised person marked «…» as scripts/build.ts finds them, so a mark can run
// on over the next words. Names are the councillors' as published in the minutes.
function parse(marked: string): { seg: string; refs: Ref[]; names: string[] } {
  let seg = ''
  const refs: Ref[] = []
  const names: string[] = []
  for (const [i, part] of marked.split(/[«»]/).entries()) {
    if (i % 2) {
      refs.push([seg.length, part, null, seg.length + part.length])
      names.push(part)
    }
    seg += part
  }
  return { seg, refs, names }
}
const speakers = (marked: string) => {
  const { seg, refs } = parse(marked)
  return speaking(seg, refs).map(r => r[1])
}
const reasons = (marked: string) => {
  const { seg, refs } = parse(marked)
  return silent(seg, refs)
}

test('14.10.2026: people proposed right after a list of speakers do not speak, those proposing them do', () => {
  expect(
    speakers(
      'Diskussionsteilnehmer: «RH Safi, SPD» «RH Hendricks,» CDU «RH Immel, AfD» «RH Wyen,» FDP / VOLT «RH Safi (SPD)» schlägt für die SPD-Fraktion «RH Ritters» vor. «RH Hendricks (CDU)» schlägt für die CDU-Fraktion RH W. Schmitz vor. «RH Immel (AfD)» schlägt für die AfD-Fraktion «RF Walker» vor. «RH Wyen (FDP / VOLT)» schlägt für die Fraktionen FDP/VOLT, DIE LINKE / Die PARTEI und BÜNDNIS 90 / DIE GRRÜNEN «RH Diawuoh» vor. Da es mehr Vorschläge gibt',
    ),
  ).toEqual([
    'RH Safi, SPD',
    'RH Hendricks,',
    'RH Immel, AfD',
    'RH Wyen,',
    'RH Safi (SPD)',
    'RH Hendricks (CDU)',
    'RH Immel (AfD)',
    'RH Wyen (FDP / VOLT)',
  ])
  expect(
    speakers(
      'Diskussionsteilnehmer: «RH Immel», AfD «RH Hendricks (CDU)» schlägt für die CDU-Fraktion «RH S. Schmitz» vor. «RH Immel (AfD)» schlägt für die AfD-Fraktion «RF Gehrig» vor. Da es mehr Vorschläge gibt',
    ),
  ).toEqual(['RH Immel', 'RH Hendricks (CDU)', 'RH Immel (AfD)'])
})

test('14.10.2026: elected people named alone on a line do not speak', () => {
  expect(
    speakers(
      'Es wird folgendes festgelegt: a) Mitglied der Verbandsversammlung der ITK Rheinland «RH Dominic Gläser» b) stellvertretendes Mitglied der Verbandsversammlung der ITK Rheinland «RH Simon Schmitz» ',
    ),
  ).toEqual([])
  expect(
    speakers(
      'Der Rat wählt in die Veranstaltergemeinschaft „Radio Mönchengladbach e. V.“ folgende Mitglieder: 1. BM Gülistan Yüksel (SPD) 2. «RH Simon Schmitz (CDU)» ',
    ),
  ).toEqual([])
})

test('14.10.2026: a declared bias is not a speech', () => {
  expect(
    speakers('Befangenheit wird zum Tagesordnungspunkt 22 von «RH Theuerzeit (SPD)» angezeigt. Öffentlicher Teil'),
  ).toEqual([])
})

test('14.10.2026: a proposed person who speaks at another item is still counted there', () => {
  expect(
    speakers(
      'Diskussionsteilnehmer: «RH Diawuoh, FDP / VOLT» «RF Wintzen,» DIE LINKE / Die PARTEI «RH Dr. Wolkowski», BÜNDNIS 90 / DIE GRÜNEN «RH Diawuoh (FDP / VOLT)» erläutert den Hintergrund',
    ),
  ).toHaveLength(4)
})

test.each([
  [
    'two proposed for one post, with the Fraktion in between',
    '«RH Dr. Schlegelmilch» schlägt für die CDU-Ratsfraktion «RH Post» oder BM Heinen-Dauber vor.',
    ['RH Dr. Schlegelmilch'],
  ],
  [
    'proposed for a) and b)',
    'Diskussionsteilnehmer: «RF Finger (FDP)» «RH Dr. Schlegelmilch» schlägt zu a) «RH Heinen» und «RH Eibenberger» vor. «RH Heinrichs» schlägt zu a) «RH Vennen» und zu b) «RH Schiffers» und «RF Koczelnik» vor.',
    ['RF Finger (FDP)', 'RH Dr. Schlegelmilch', 'RH Heinrichs'],
  ],
  [
    'proposed as deputy',
    '«RH Dr. Schlegelmilch, CDU» schlägt «RH Hendricks, CDU,» als 2. Stellvertreter des Vorsitzenden vor.',
    ['RH Dr. Schlegelmilch, CDU'],
  ],
  [
    'asked to count votes',
    'Oberbürgermeister Bude bittet «RF Klump (SPD)» und «RH Wunderlich (CDU)» als Stimmzähler zu fungieren.',
    [],
  ],
  [
    'ready to count votes',
    '«RH Heinen (CDU)» und «RH Vennen (SPD)» erklären sich bereit, als Stimmzähler zu fungieren.',
    [],
  ],
  [
    'appointed to count votes',
    'Zu Stimmzählern bestimmt Oberbürgermeister Heinrichs «RH Elsen (SPD)» und «RF Stephan (FDP)». Hiergegen erhebt sich kein Widerspruch.',
    [],
  ],
  ['biased', '«Ratsfrau Wilms» – SPD – und «Ratsherr Eibenberger» – CDU – erklären sich zum TOP 10 für befangen.', []],
  [
    'biased, takes no part',
    '«RF Finger (FDP)» und «RH Pauls (CDU)» nehmen an Beratung und Beschlussfassung wegen Befangenheit nicht teil.',
    [],
  ],
  [
    'list of biases',
    'Folgende Befangenheiten werden angezeigt: «RH Dr. Schlegelmilch (CDU)» zu TOP 14, «RH Bohlen (SPD)» zu TOP 14',
    [],
  ],
  [
    'oath',
    'Hiernach verpflichtet er die stellvertretenden «sachkundigen Bürger Georg Burghart» und David Suhari nach folgender Formel:',
    [],
  ],
  ['back in the room', 'Enthaltungen: 6 «sB Masuhr» kehrt in den Kreis der Ausschussmitglieder zurück.', []],
  [
    'new member',
    'Hauptausschuss Für Angela Tillmann jetzt neues Mitglied RH Thomas Fegers. «RF Ursula Klawuhn» ist neues stellv. Mitglied.',
    [],
  ],
  [
    'swapped member',
    'Umweltausschuss 2. stv. Mitglied Bis 31.12.2005: «RH Deicke» neu ab 1.1.2006: «RH Dr. Aschmutat» ',
    [],
  ],
  [
    'term of office',
    'Ratsfrau Berten bis Mitte 2015 3. RH Wolfgang Wolff (CDU) «Ratsherr Kirschner» bis Mitte 2015',
    [],
  ],
])('not a speech: %s', (_, text, want) => {
  expect(speakers(text)).toEqual(want)
})

test.each([
  ['"schlägt vor, dass"', '«RH Heinrichs (SPD)» schlägt vor, die Vorlage zu vertagen.'],
  ['turned around', 'Daraufhin schlägt «RH Fegers» vor, den Punkt zu vertagen.'],
  ['Fraktion between dashes', '«RH Schaper» – DIE LINKE – bemängelt, dass es zu dem Zeitproblem gekommen ist.'],
  [
    'mark runs on over the verb',
    '«RH Schaper, LiLO, hält die Schließung der Schulbäder Hardt,» Morr und Odenkirchen für unvertretbar.',
  ],
  ['verb with a capital', '«RH Fegers Bedankt» sich im Namen aller Mitglieder beim Ausschussvorsitzenden'],
  ['quoted', '«Ratsherr Boss», CDU: „Herr Oberbürgermeister, meine Damen und Herren“'],
  [
    "somebody else's hint",
    'Dieser Hinweis kam im Vorfeld der Sitzung von «RH Schultz (DIE LINKE)». Zudem wurde TOP 12.2 aufgenommen.',
  ],
  ['asks a question', 'Es folgt die Frage von «RH Löffler, SPD,» nach dem Ausblick des Rettungsdienstes.'],
  [
    'thanks for congratulations',
    'Des Weiteren gratuliert OB Bude, SPD, «RF Stephan , FDP,» zur Geburt ihrer Tochter. Sie bedankt sich daraufhin mit einer kleinen Rede.',
  ],
  [
    'speaks right after the vote tellers',
    'Zu Stimmzählern werden die Ratsherren Stevens (CDU) und Büschgens (SPD) bestellt. «RH Oberem (FW)» zeigt zu TOP 32 verlängerte Redezeit an.',
  ],
  [
    'listed speakers after an election',
    'pers. Stellvertreter SPD Nachfolge RH Detlef Klump Diskussionsteilnehmer: «RH Fegers (SPD)», «RF Brombeis (Die Grünen)» ',
  ],
  [
    'listed speakers without a verb',
    'Weitere Wortbeiträge: «RH Meisterling-Riecks, B 90/Die Grünen» «RH Dr. Schlegelmilch,» CDU «RH Heinrichs, SPD» ',
  ],
  ['joined by "und"', '«RH Mevissen» und «RH Boss» bedanken sich für die umfangreichen Ausführungen.'],
  [
    'somebody biased is named next',
    '«RH Heinrichs (SPD)» fragt nach den Kosten. RF Finger nimmt an der Beratung nicht teil.',
  ],
])('still a speech: %s', (_, text) => {
  expect(speakers(text)).toEqual(parse(text).names)
})

test('silent gives the reason per person', () => {
  expect(reasons('«RH Safi (SPD)» schlägt für die SPD-Fraktion «RH Ritters» vor.')).toEqual([null, 'proposed'])
  expect(reasons('OB Bude bittet «RF Yüksel (SPD)» und «RH Blank (CDU)» als Stimmzähler zu fungieren.')).toEqual([
    'teller',
    'teller',
  ])
})

// here the marks carry the person's name, as build.ts resolves it from the attendance list
const named = (seg: string, at: string, k: string) => {
  const pos = seg.indexOf(at)
  return speaking(seg, [[pos, k, null, pos + at.length]])
}

test('somebody sworn in or leaving still speaks if a list of speakers names them', () => {
  const baus =
    'Ratsherr Baus wird verpflichtet: „Ich verpflichte mich“. Bei der anschließenden Diskussion an der sich die Ratsherren Heynckes, Dr. Brenner und Baus sowie Herr Prof. Dr. Schitthelm beteiligen, wird der Vorschlag kritisiert.'
  expect(named(baus, 'Ratsherr Baus', 'Ralph Baus')[0]?.[0]).toBe(baus.indexOf('Baus sowie'))
  const grimpe =
    'Er verpflichtet die sachkundige Bürgerin Gudrun Grimpe-Christen nach folgender Formel: „Ich verpflichte mich“. An der anschließenden Diskussion beteiligen sich Beigeordneter Dr. Fischer, BM Elsen, BM Schroeren, sB’in Grimpel-Christen und Herr Dr. Hoeps Es werden folgende Anträge gestellt'
  expect(named(grimpe, 'sachkundige Bürgerin Gudrun Grimpe-Christen', 'Gudrun Grimpe-Christen')).toHaveLength(1)
  const stevens =
    'Es folgen Wortmeldungen von Herrn Dr. Brenner, Herrn Krichel-Mäurer, Ratsherrn Stevens und Frau Räder. Herr Dedden verlässt die Sitzung um 18.39 Uhr. Ratsherr Stevens verlässt die Sitzung um 18.52 Uhr.'
  expect(named(stevens, 'Ratsherr Stevens', 'Friedhelm Stevens')).toHaveLength(1)
})

test('a list of speakers restores nobody it does not name', () => {
  const list = 'Es folgen Wortmeldungen von Herrn Dr. Brenner, Herrn Stevens und Frau Räder. '
  // "Herrn Stevens" may be somebody else of that name
  expect(named(`${list}Ratsherr Stevens verlässt die Sitzung.`, 'Ratsherr Stevens', 'Friedhelm Stevens')).toEqual([])
  expect(named(`${list}Ratsherr Baus verlässt die Sitzung.`, 'Ratsherr Baus', 'Ralph Baus')).toEqual([])
})

test('13.04.2011: a precautionary bias followed by a remark is a speech, the bias alone is not', () => {
  expect(
    speakers(
      'zu TOP 6 erklären sich für befangen: «RH Beine, SPD,» (tätig im Aufsichtsrat der Biosolargenossenschaft GmbH) «RH Hendricks, CDU,» (organschaftlich tätig bei einem der Gründungsmitglieder) «RH Sasserath, Grüne,» (vorsorglich) Er bezieht sich auf seine Ausführungen im Hauptausschuss «RF Brombeis, Grüne,» (vorsorglich) zu TOP 13 ',
    ),
  ).toEqual(['RH Sasserath, Grüne,'])
})

test.each([
  [
    '07.02.2007',
    'An der Beschlussfassung nehmen nicht teil: Die Sitzungsleitung wird in Vertretung RH/Bürgermeister Schroeren übernehmen. «RH Paulus zu TOP» 18 weil er als Geschäftsführer eines Bewerbers aktiv am Ausschreibungsverfahren teilgenommen hat. «RF Yüksel zu TOP» 17 und 18, weil Sie dem Kreisvorstand angehört.',
  ],
  [
    '01.10.2014',
    'Bezüglich möglicher Befangenheiten teilt Oberbürgermeister Reiners mit, dass «RH Fegers (SPD)» in der Hauptausschusssitzung zum Tagesordnungspunkt 25 an Beratung und Beschlussfassung nicht teilgenommen habe.',
  ],
])('%s: announcing that one takes no part is not a speech', (_, text) => {
  expect(speakers(text)).toEqual([])
})
