/** Key: the Gremium number (__kgrnr) in the Ratsinformationssystem. Committees keep their number when they
 * are renamed, so the name here is the current one (as in the RIS). */

export const RAT = 83

export const GREMIEN: ReadonlyMap<number, string> = new Map([
  [83, 'Rat'],
  [76, 'Hauptausschuss'],
  [125, 'Ausschuss für Finanzen, Beteiligungen und Wirtschaft'],
  [82, 'Ausschuss für Planung, Bauen und Stadtentwicklung'],
  [229, 'Ausschuss für Umwelt und Mobilität'],
  [88, 'Umwelt- und Feuerwehrausschuss'],
  [227, 'Ausschuss für Feuerwehr, öffentliche Ordnung und Katastrophenschutz'],
  [228, 'Ausschuss für Betriebe und Vergaben'],
  [85, 'Ausschuss für Schule und Bildung'],
  [78, 'Jugendhilfeausschuss'],
  [68, 'Ausschuss für Soziales, Gesundheit, Senioren und Gleichstellung'],
  [269, 'Ausschuss für Chancengerechtigkeit und Integration'],
  [80, 'Ausschuss für Kultur'],
  [75, 'Ausschuss für Freizeit, Sport und Bäder'],
  [73, 'Ausschuss für Anregungen und Beschwerden'],
  [84, 'Rechnungsprüfungsausschuss'],
])

// RIS_BASE points tests at a local stand-in for the city's server
export const BASE = process.env.RIS_BASE ?? 'https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi'
