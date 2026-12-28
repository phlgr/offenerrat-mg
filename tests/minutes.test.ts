import { describe, expect, test } from 'bun:test'

import { trimTitle } from '../scripts/antrag'
import { decision } from '../scripts/decisions'
import { debateStart, findHeading, letters, minutesResult, notSpeaking, section, voteResult } from '../scripts/minutes'

const NAMES: [string, RegExp][] = [
  ['CDU', /\bCDU\b/],
  ['SPD', /\bSPD\b/],
  ['Grüne', /Grüne/],
  ['FDP', /\bFDP\b/],
  ['Linke', /Linke/i],
]
const parties = (s: string) => NAMES.filter(([, r]) => r.test(s)).map(([p]) => p)
const result = (text: string, by: string[], joint = false) =>
  minutesResult(text, { start: 0, end: text.length, joint }, by, parties)

describe('voteResult reads a recorded vote', () => {
  test.each([
    [': Einstimmiger Beschluss mit 5 Enthaltungen', 'Einstimmig'],
    [': Mit Stimmenmehrheit abgelehnt Ja-Stimmen: 3 Nein-Stimmen: 16', 'Abgelehnt'],
    [': Mit Stimmenmehrheit abgelehn', 'Abgelehnt'],
    [': Mit Stimmenmehrheit nicht empfohlen (Ja-Stimmen: 2, Nein-Stimmen: 18)', 'Abgelehnt'],
    [': Mit Änderungen beschlossen Ja-Stimmen: 18 Nein-Stimmen: 0', 'Einstimmig'],
    [': Abweichende Beschlussempfehlung Ja 18 Nein 0 Enthaltung 0', 'Einstimmig'],
    [': Ja-Stimmen: 34 Nein-Stimmen: 39', 'Abgelehnt'],
    [': 48 Ja, 25 Nein', 'Mehrheitlich'],
    [': 20 Nein-Stimmen, 3 Ja-Stimmen', 'Abgelehnt'],
    [': Einstimmige Verweisung in den Hauptausschuss', 'Vertagt'],
  ])('%s', (text, want) => {
    expect(voteResult(text)).toEqual({ result: want, voted: true })
  })

  test.each([
    [': Kenntnisnahme', 'Kenntnisnahme'],
    [': Ohne Abstimmung', 'Sonstiges'],
    [': Vom Antragsteller zurückgezogen', 'Sonstiges'],
    [': An den nächsten Hauptausschuss verwiesen', 'Vertagt'],
  ])('%s is not a vote', (text, want) => {
    expect(voteResult(text)).toEqual({ result: want, voted: false })
  })

  test.each([[': Mit Änderungen beschlossen'], [': Beschlossen (Ja 8 Nein 10 Enthaltung 50)'], ['']])(
    '"%s" settles nothing',
    text => {
      expect(voteResult(text)).toBeNull()
    },
  )
})

describe('minutesResult finds the vote on the Antrag', () => {
  test('a single vote', () => {
    expect(result('Antrag der SPD. Abstimmungsergebnis: Einstimmiger Beschluss', ['SPD'])?.result).toBe('Einstimmig')
  })
  test('named among several', () => {
    const text =
      'Abstimmungsergebnis zum Antrag von SPD und FDP: mehrheitlich beschlossen. ' +
      'Abstimmungsergebnis zum Antrag der Fraktion Die Linke: mit 3 Ja-Stimmen mehrheitlich abgelehnt.'
    expect(result(text, ['Linke'])?.result).toBe('Abgelehnt')
  })
  test('not the one called on the Antrag of others', () => {
    const text =
      'Er lässt zuerst über den Antrag der Ratsfraktion Die Grünen abstimmen. Abstimmungsergebnis: Mit Stimmenmehrheit ' +
      'abgelehnt Danach lässt er über den Beschlussentwurf abstimmen. Abstimmungsergebnis: Mit Stimmenmehrheit beschlossen'
    expect(result(text, ['CDU', 'SPD'])?.result).toBe('Mehrheitlich')
  })
  test('not the one on procedure', () => {
    const text =
      'Er lässt über den Geschäftsordnungsantrag auf Schluss der Beratung abstimmen. Abstimmungsergebnis: Einstimmiger ' +
      `Beschluss ${'Es folgt eine weitere Aussprache. '.repeat(10)} Abstimmungsergebnis: Mit Stimmenmehrheit abgelehnt`
    expect(result(text, ['FDP'])?.result).toBe('Abgelehnt')
  })
  test('an adopted referral puts the Antrag off', () => {
    const text = 'Der Rat stimmt der Verweisung an den Ausschuss zu Abstimmungsergebnis: Einstimmiger Beschluss'
    expect(result(text, ['Grüne'])).toEqual({ result: 'Vertagt', voted: true })
  })
  test('points voted on separately count only if they agree', () => {
    const first = 'Abstimmungsergebnis: Zu Punkt 1: Mit Stimmenmehrheit beschlossen Zu Punkt 2: Mit Stimmenmehrheit'
    expect(result(`${first} beschlossen`, ['SPD'])?.result).toBe('Mehrheitlich')
    expect(result(`${first} abgelehnt`, ['SPD'])).toBeNull()
  })
  test('different results settle nothing', () => {
    const text =
      'Abstimmungsergebnis: Einstimmiger Beschluss Es folgt. Abstimmungsergebnis: Mit Stimmenmehrheit abgelehnt'
    expect(result(text, ['SPD'])).toBeNull()
  })
  test('a vote on the text of others settles nothing', () => {
    const text = 'RH Horst stellt den Antrag der CDU vor. Abstimmungsergebnis: einstimmig'
    expect(result(text, ['Linke'])).toBeNull()
    const joined = 'Sie lässt über den Fraktionsantrag der SPD abstimmen. Abstimmungsergebnis: einstimmig'
    expect(result(joined, ['CDU'])).toBeNull()
  })
  test('passing the Antrag on puts it off', () => {
    const text =
      'Der Ausschuss empfiehlt, den Antrag an den Hauptausschuss weiterzuleiten. Abstimmungsergebnis: Einstimmig'
    expect(result(text, ['FDP'])?.result).toBe('Vertagt')
  })
  test('after several headings the vote must name the Fraktion', () => {
    expect(result('Abstimmungsergebnis: Einstimmiger Beschluss', ['SPD'], true)).toBeNull()
    expect(result('Antrag der SPD. Abstimmungsergebnis: Einstimmiger Beschluss', ['SPD'], true)?.result).toBe(
      'Einstimmig',
    )
  })
})

describe('sections', () => {
  const t =
    'Tagesordnung: 1. Radwege an der Hauptstraße; hier: Antrag der SPD 2. Neue Bäume in der Innenstadt Protokollierung ' +
    'Der Vorsitzende eröffnet die Sitzung. Zu Punkt Radwege an der Haupt-straße; 1. hier: Antrag der SPD ' +
    `${'RH A spricht dazu ausführlich. '.repeat(6)}Abstimmungsergebnis: Einstimmiger Beschluss ` +
    'Zu Punkt 2. Neue Bäume in der Innenstadt Abstimmungsergebnis: Kenntnisnahme'
  const from = debateStart(t)
  const find = (title: string) => findHeading(t, letters(t.slice(from)), from, title)

  test('start after the table of contents', () => {
    const at = find('Radwege an der Hauptstraße; hier: Antrag der SPD')
    expect(at).toBeGreaterThan(t.indexOf('Protokollierung'))
    const s = section(t, at ?? 0, 'Radwege an der Hauptstraße; hier: Antrag der SPD', [at ?? 0])
    expect(s?.joint).toBe(false)
    expect(t.slice(s?.start, s?.end)).toEndWith('Einstimmiger Beschluss ')
  })
  test('do not take over the next item where the minutes refer elsewhere', () => {
    const title = 'Fusion der Datenzentralen; hier: Antrag der CDU'
    const text = `Zu Punkt ${title} Siehe Protokollierung zu TOP 18 Zu Punkt 19. Taxentarif Abstimmungsergebnis: Einstimmig`
    const s = section(text, text.indexOf('Fusion'), title, [])
    expect(text.slice(s?.start, s?.end)).toEndWith('TOP 18 ')
  })
  test('need the title in the debate', () => {
    expect(find('Sanierung der Turnhalle am Stadion')).toBeNull()
  })
  test('a motion about "Abstimmungsergebnissen" is not a vote', () => {
    const toc =
      '1. Veröffentlichung von Abstimmungsergebnissen Protokollierung Der Vorsitzende. Abstimmungsergebnis: einstimmig'
    expect(debateStart(toc)).toBe(toc.indexOf('Protokollierung'))
  })
})

const kirschner = (t: string) => notSpeaking(t, { start: 0, end: t.length, joint: false }, t.indexOf('RH Kirschner'))
test('people appointed by an Antrag do not speak on it', () => {
  const personnel = 'Umbesetzung von Ausschüssen; hier: Antrag der CDU Neues Mitglied: RH Kirschner, CDU'
  const debate = 'Radwege; hier: Antrag der CDU Diskussionsteilnehmer: RH Kirschner, CDU'
  expect([personnel, debate].map(kirschner)).toEqual([true, false])
})

test('trimTitle drops what is left of "hier: …"', () => {
  expect(trimTitle('Radwege in der Innenstadt; hier: Gemeinsamer')).toBe('Radwege in der Innenstadt')
  expect(trimTitle('Radwege in der Innenstadt')).toBe('Radwege in der Innenstadt')
})

test('decisions apply to one motion only', () => {
  expect(decision('2003-07-23#83_225', '25', ['FDP'])?.result).toBe('Sonstiges')
  expect(decision('2003-07-23#83_225', '25', ['CDU'])).toBeUndefined()
})
