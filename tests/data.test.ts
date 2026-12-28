import { expect, test } from 'bun:test'

import {
  DISRUPT_TYPES,
  council,
  GREMIEN,
  OUTCOMES,
  PARTIES,
  PARTY_SLUGS,
  TOPICS,
  WPS,
  disrupt,
  members,
  motionBy,
  motions,
  partyColor,
  people,
  sessions,
  silentWps,
  speech,
  votes,
} from '@/data'
import antraege from '@/data/antraege.json'
import { memberMeta, noSpeechNote } from '@/meta'

const inRange = (i: number, n: number) => Number.isInteger(i) && i >= 0 && i < n
const badRows = <T>(rows: T[], ok: (r: T) => boolean) => rows.filter(r => !ok(r)).slice(0, 3)

test('sessions have valid dates, Wahlperioden and gremien', () => {
  expect(badRows(sessions, s => /^\d{4}-\d{2}-\d{2}$/.test(s.date) && !Number.isNaN(Date.parse(s.date)))).toEqual([])
  expect(badRows(sessions, s => (WPS as readonly string[]).includes(s.wp))).toEqual([])
  expect(badRows(sessions, s => inRange(s.gremium, GREMIEN.length))).toEqual([])
  expect(badRows(sessions, s => !s.pdf || /^\d+$/.test(s.pdf))).toEqual([])
})

test('every row points at an existing session, member, topic and category', () => {
  const S = sessions.length
  const M = members.length
  const T = TOPICS.length
  expect(badRows(speech, ([s, m, t, p]) => inRange(s, S) && inRange(m, M) && inRange(t, T) && p > 0)).toEqual([])
  expect(
    badRows(
      motions,
      ([s, ps, t, o]) =>
        inRange(s, S) &&
        ps.length > 0 &&
        ps.every(p => inRange(p, PARTIES.length)) &&
        inRange(t, T) &&
        inRange(o, OUTCOMES.length),
    ),
  ).toEqual([])
  expect(badRows(votes, ([s, o, t]) => inRange(s, S) && inRange(o, OUTCOMES.length) && inRange(t, T))).toEqual([])
  expect(
    badRows(
      disrupt,
      ([s, ty, m, p, t]) =>
        inRange(s, S) &&
        inRange(ty, DISRUPT_TYPES.length) &&
        (m === -1 || inRange(m, M)) &&
        (p === -1 || inRange(p, PARTIES.length)) &&
        inRange(t, T),
    ),
  ).toEqual([])
  expect(badRows(members, m => inRange(m.party, PARTIES.length) && [-1, 0, 1].includes(m.gender))).toEqual([])
})

test('profile URLs are unique, so no prerendered page overwrites another', () => {
  const slugs = people.map(p => p.slug)
  expect(slugs.filter((s, i) => slugs.indexOf(s) !== i)).toEqual([])
  expect(slugs.filter(s => !s)).toEqual([])
  expect(new Set(PARTY_SLUGS).size).toBe(PARTY_SLUGS.length)
})

test('session durations are plausible (a typo in the session list once made one 16 hours long)', () => {
  expect(badRows(sessions, s => s.dur === null || (s.dur > 0 && s.dur <= 12 * 60))).toEqual([])
})

test('the current council has one seat per member and one Oberbürgermeister', () => {
  expect(council.length).toBeGreaterThan(50)
  expect(new Set(council.map(s => s.name)).size).toBe(council.length)
  expect(council.filter(s => s.role === 'Oberbürgermeister')).toHaveLength(1)
  expect(council.filter(s => s.person !== null).length / council.length).toBeGreaterThan(0.9)
})

test('Ratsmitglieder without a Wortmeldung have a profile, a Wahlperiode and no speech rows', () => {
  const spoke = new Set(speech.map(r => r[1]))
  const silent = [...members.keys()].filter(m => silentWps[m].length)
  expect(silent.length).toBeGreaterThan(0)
  expect(badRows(silent, m => !spoke.has(m) && !members[m].sb)).toEqual([])
  expect(badRows(silent, m => silentWps[m].every(w => (WPS as readonly string[]).includes(w)))).toEqual([])
  const listed = (m: number) => spoke.has(m) || silentWps[m].length > 0 || disrupt.some(r => r[2] === m)
  expect(badRows([...members.keys()], listed)).toEqual([])
})

const ledByOwnFraktion = (i: number) =>
  motionBy[i] === -1 || (members[motionBy[i]] !== undefined && motions[i][1].includes(members[motionBy[i]].party))

test('the Wortführung of an Antrag is a member of one of its Fraktionen', () => {
  expect(motionBy.length).toBe(motions.length)
  expect(badRows([...motions.keys()], ledByOwnFraktion)).toEqual([])
  expect(motionBy.filter(m => m >= 0).length).toBeGreaterThan(motions.length / 3)
})

test('every Fraktionsantrag has a slot in antraege.json, most with a title and a Vorlage', () => {
  for (const k of ['title', 'page', 'vorlage', 'kvonr'] as const) expect(antraege[k].length).toBe(motions.length)
  expect(badRows(antraege.page, p => p === null || (Number.isInteger(p) && p > 0))).toEqual([])
  expect(badRows(antraege.kvonr, k => k === null || (Number.isInteger(k) && k > 0))).toEqual([])
  expect(badRows([...motions.keys()], i => (antraege.kvonr[i] === null) === (antraege.vorlage[i] === null))).toEqual([])
  // official agenda titles run up to about 420 characters
  expect(badRows(antraege.title, t => t === null || (t.length >= 4 && t.length <= 600))).toEqual([])
  // most come from the RIS agendas; a drop below these means the agenda pages or the minutes changed format
  expect(antraege.title.filter(Boolean).length / motions.length).toBeGreaterThan(0.95)
  expect(antraege.kvonr.filter(k => k !== null).length / motions.length).toBeGreaterThan(0.85)
})

test('every party has its own color in index.css, and only „Andere“ shares the neutral one', async () => {
  const css = await Bun.file(new URL('../src/index.css', import.meta.url)).text()
  const light = css.slice(css.indexOf(':root {\n  --g0'), css.indexOf('.dark {\n  --g0'))
  const colors = PARTIES.map((_, p) => {
    const name = partyColor(p).slice('var('.length, -1)
    return light.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1]
  })
  expect(colors).not.toContain(undefined)
  expect(new Set(colors).size).toBe(PARTIES.length)
  expect(PARTIES.filter((_, p) => partyColor(p) === 'var(--p-other)')).toEqual(['Andere'])
})

const leaderOf = (date: string, title: string) => {
  const i = motions.findIndex(([s], n) => sessions[s].date === date && antraege.title[n]?.startsWith(title))
  expect(i).toBeGreaterThanOrEqual(0)
  const by = motionBy[i]
  return by === null || by < 0 ? null : members[by].name
}

test('motions placed in the table of contents have the leader their own agenda item names, or none', () => {
  expect(leaderOf('2012-12-19', 'Kündigung Entsorgungsvertrag')).toBe('Anno Jansen-Winkeln')
  expect(leaderOf('2012-12-19', 'Kostentransparenz bei Beschlüssen')).toBe('Karl Sasserath')
  expect(leaderOf('2006-04-05', 'Resolution zum Kinder- und Jugendförderungsgesetz')).toBeNull()
})

test('Elke Hermanns belongs to the CDU: "RF Hermanns, über den Antrag der SPD-Fraktion" names no Fraktion of hers', () => {
  expect(members.filter(m => m.name === 'Elke Hermanns').map(m => PARTIES[m.party])).toEqual(['CDU'])
})

const spoke = (date: string, name: string) =>
  speech.some(([s, m]) => sessions[s].date === date && members[m].name === name)

test('four speeches lost to a mention as sworn in, leaving or biased are counted', () => {
  expect(spoke('2018-04-25', 'Ralph Baus')).toBe(true)
  expect(spoke('2015-03-26', 'Gudrun Grimpe-Christen')).toBe(true)
  expect(spoke('2012-09-11', 'Friedhelm Stevens')).toBe(true)
  expect(spoke('2011-04-13', 'Karl Sasserath')).toBe(true)
})

test('a member without a recorded speech is not said to have never spoken', () => {
  const person = people.find(p => p.name === 'Udo Blank')
  const note = noSpeechNote('Udo Blank', ['VII', 'VIII'])
  expect(note).toContain('keine Wortmeldung von Udo Blank erfasst')
  expect(note).toContain('nach der letzten Abstimmung')
  expect(person && JSON.stringify(memberMeta(person))).toContain('ohne erfasste Wortmeldung')
})
