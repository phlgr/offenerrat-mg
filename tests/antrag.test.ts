import { describe, expect, test } from 'bun:test'

import { agendaAntrag } from '../scripts/antrag'

const read = (title: string, session = '2026-12-16') => {
  const a = agendaAntrag(title, session)
  return a && [a.by, a.date]
}

const sure = (date: string) => {
  const a = agendaAntrag(`Antrag der SPD ${date}`, '2026-12-16')
  return [a?.usual, a?.yearInferred]
}

describe('agendaAntrag reads the date', () => {
  test.each([
    ['usual', 'X; hier: Antrag der SPD-Ratsfraktion vom 20.11.2026', 'SPD-Ratsfraktion', '20.11.2026'],
    ['usual, kept as written', 'X; hier: Antrag der SPD-Ratsfraktion vom 1.6.2026', 'SPD-Ratsfraktion', '1.6.2026'],
    ['no year', 'hier: Antrag der CDU- und SPD-Ratsfraktionen vom 20.11.', 'CDU- und SPD-Ratsfraktionen', '20.11.2026'],
    [
      'no "vom"',
      'Antrag der Ratsfraktion Die Linke/Die Partei 03.11.2026',
      'Ratsfraktion Die Linke/Die Partei',
      '03.11.2026',
    ],
    ['two-digit year', 'Antrag der Ratsfraktion Die Linke vom 3.11.26', 'Ratsfraktion Die Linke', '03.11.2026'],
    ['"v."', 'Antrag der FWG v. 09.08.2015', 'FWG', '09.08.2015'],
    ['"v." and two-digit year', 'Antrag der CDU-Ratsfraktion v. 09.07.03', 'CDU-Ratsfraktion', '09.07.2003'],
    ['"von"', 'Antrag der CDU-Ratsfraktion von 22.11.2012', 'CDU-Ratsfraktion', '22.11.2012'],
    [
      '"am"',
      'Antrag der SPD-, FDP- und Grünen-Ratsfraktionen am 06.04.2021',
      'SPD-, FDP- und Grünen-Ratsfraktionen',
      '06.04.2021',
    ],
    ['"vom" run together', 'Antrag der Ratsfraktion Die Grünenvom 11.03.2020', 'Ratsfraktion Die Grünen', '11.03.2020'],
    [
      'space in the date',
      'Antrag der Ratsfraktionen von CDU und FDP vom 15.02. 2008',
      'Ratsfraktionen von CDU und FDP',
      '15.02.2008',
    ],
    [
      '"PIRATEN"',
      'Antrag der Grünen und der DIE PIRATEN-PARTEI Ratsgruppe v. 24.07.2015',
      'Grünen und der DIE Piraten-PARTEI Ratsgruppe',
      '24.07.2015',
    ],
    ['the first of two', 'Antrag von den Grünen vom 16.03.06 für die Sitzung am 21.06.06', 'den Grünen', '16.03.2006'],
  ])('%s', (_, title, by, date) => {
    expect(read(title)).toEqual([by, date])
  })

  test.each([
    ['the year of the session', 'vom 20.11.', '2026-12-16', '20.11.2026'],
    ['the day of the session', 'vom 20.11.', '2026-11-20', '20.11.2026'],
    ['the year before', 'vom 15.11.', '2018-02-28', '15.11.2017'],
    ['a mistyped year', 'vom 20.08.215', '2015-09-01', '20.08.2015'],
    ['a cut-off year', 'vom 08.03.0', '2007-03-21', '08.03.2007'],
    ['a doubled dot', 'vom 31.08..2007', '2007-09-12', '31.08.2007'],
  ])('takes the year from the session: %s', (_, written, session, date) => {
    expect(read(`Antrag der SPD-Ratsfraktion ${written}`, session)).toEqual(['SPD-Ratsfraktion', date])
  })

  test('says how sure the date is', () => {
    expect(sure('vom 20.11.2026')).toEqual([true, false])
    expect(sure('vom 20.11.26')).toEqual([false, false])
    expect(sure('vom 20.11.')).toEqual([false, true])
  })
})

test.each([
  ['no Antrag', 'Bericht der Verwaltung vom 20.11.2026'],
  ['no date', 'hier: Antrag der SPD-Ratsfraktion'],
  ['a date before the Antrag', 'Fest am 03.10.2026; hier: Antrag der SPD-Ratsfraktion'],
  ['a date in the next part of the title', 'Antrag der SPD-Ratsfraktion; Sitzung am 03.10.2026'],
  ['the date of the subject', 'Antrag der SPD-Ratsfraktion zum Stadtfest am 03.10.2026'],
  ['the subject’s date without a year', 'Antrag der SPD-Ratsfraktion für einen Aktionstag am 3.10.'],
  ['a period', 'Antrag der SPD-Ratsfraktion 01.01.-31.12.'],
  ['a period with a full second date', 'Antrag der SPD-Ratsfraktion vom 3.4. bis 5.4.2026'],
  ['an impossible date', 'Antrag der SPD-Ratsfraktion vom 45.13.26'],
  ['a section number', 'Antrag der SPD-Ratsfraktion 3.1.2.4 Radwege'],
  ['a paper on an Antrag', 'Beschlussvorlage zum Antrag der Ratsfraktion Bündnis90/Die Grünen vom 15.11. (2710/IX)'],
  ['a paper on a Fraktionsantrag', 'Bericht zum Fraktionsantrag der SPD vom 15.11.26'],
])('agendaAntrag finds none: %s', (_, title) => {
  expect(read(title)).toBeNull()
})
