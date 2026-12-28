/**
 * Motions whose leader was looked up by hand. The minutes print the title of an agenda item differently from the
 * table of contents, so these were placed in the table of contents and credited to whoever spoke first afterwards,
 * at another item. Session, date and start of the title, then who leads the motion (null: nobody is named).
 */
export const LEADERS: [sid: string, date: string, title: string, by: [name: string, party: string] | null][] = [
  // p. 35 "Diskussionsteilnehmer zu Tagesordnungspunkt 10 und 10.1: RH Püllen (FWG), …, RH Dr. Jansen-Winkeln (FDP)"
  ['2012-12-19#83_2078', '30.11.2012', 'Kündigung Entsorgungsvertrag', ['Anno Jansen-Winkeln', 'FDP']],
  // p. 54, item 48 "Diskussionsteilnehmer: RH Sasserath (Die Grünen), RH Dr. Schlegelmilch (CDU), …"
  ['2012-12-19#83_2078', '06.12.2012', 'Kostentransparenz bei Beschlüssen', ['Karl Sasserath', 'Grüne']],
  // item 21: a vote without a discussion
  ['2006-04-05#83_730', '08.03.2006', 'Resolution zum Kinder- und Jugendförderungsgesetz', null],
]
