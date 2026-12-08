/** Gremien (Rat and its committees) whose public minutes the pipeline reads.
 *
 * Key: the Gremium number (__kgrnr) in the Ratsinformationssystem. Committees keep their number when they
 * are renamed, so the name here is the current one (as in the RIS). The pipeline skips Bezirksvertretungen, Beiräte
 * and company boards, because most of their members are not Ratsmitglieder. Keep the order, with Rat first. */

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

export const BASE = 'https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi'
