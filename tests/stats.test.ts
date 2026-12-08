import { describe, expect, test } from 'bun:test'

import { PARTIES, members, people, slug, TOPICS } from '@/data'
import {
  cosine,
  fmtDate,
  fmtDuration,
  fmtLift,
  focusTopic,
  partySwitches,
  shares,
  spanLabel,
  substantive,
} from '@/stats'

const formal = TOPICS.findIndex(t => !substantive(TOPICS.indexOf(t)))

describe('slug', () => {
  test('transliterates German umlauts and ß', () => {
    expect(slug('Grüne')).toBe('gruene')
    expect(slug('Hans-Jürgen Weiß')).toBe('hans-juergen-weiss')
    expect(slug('Ötztal Ärger')).toBe('oetztal-aerger')
  })
  test('drops other accents and collapses punctuation', () => {
    expect(slug('  René  Müller (sB) ')).toBe('rene-mueller-sb')
  })
})

describe('shares', () => {
  test('ignore formal topics and sum to 1 over substantive ones', () => {
    const counts = TOPICS.map(() => 1)
    counts[formal] = 100
    const s = shares(counts)
    expect(s[formal]).toBe(0)
    expect(s.reduce((a, v) => a + v, 0)).toBeCloseTo(1)
  })
  test('all zeros give zero shares, not NaN', () => {
    expect(shares(TOPICS.map(() => 0)).every(v => v === 0)).toBe(true)
  })
})

describe('focusTopic', () => {
  test('picks the topic most over-represented against the baseline', () => {
    const base = TOPICS.map(() => 10)
    const mine = TOPICS.map(() => 3)
    mine[2] = 9
    expect(focusTopic(mine, base)).toBe(2)
  })
  test('needs at least `min` items in the topic', () => {
    const base = TOPICS.map(() => 10)
    const mine = TOPICS.map(() => 0)
    mine[0] = 2
    expect(focusTopic(mine, base)).toBeNull()
  })
})

test('cosine', () => {
  expect(cosine([1, 0], [1, 0])).toBe(1)
  expect(cosine([1, 0], [0, 1])).toBe(0)
  expect(cosine([0, 0], [1, 1])).toBe(0)
})

test('formatters', () => {
  expect(fmtDate('2024-03-07')).toBe('07.03.2024')
  expect(fmtLift(1.5)).toBe('×1,5')
  expect(spanLabel([2010, 2010])).toBe('2010')
  expect(spanLabel([2010, 2014])).toBe('2010–2014')
  expect(spanLabel(null)).toBe('–')
  expect(fmtDuration(45)).toBe('45 min')
  expect(fmtDuration(120)).toBe('2 h')
  expect(fmtDuration(510)).toBe('8 h 30 min')
})

test('party switches need sustained, consecutive spells', () => {
  const sw = partySwitches()
  expect(sw.length).toBeGreaterThan(0)
  for (const { spells } of sw) {
    expect(spells.length).toBeGreaterThan(1)
    for (const [i, s] of spells.entries()) {
      expect(s.n).toBeGreaterThanOrEqual(2)
      if (i) expect(s.from > spells[i - 1].to).toBe(true)
    }
  }
  // a documented switch (Methodik): Gutowski, Piraten → FDP in December 2016
  const g = sw.find(x => people[x.person].name === 'Reiner Gutowski')
  expect(g?.spells.map(s => PARTIES[s.party])).toEqual(['Piraten', 'FDP'])
})

const partiesOf = (name: string) => {
  const p = people.find(x => x.name === name)
  return [...new Set(p?.ids.map(i => PARTIES[members[i].party]))]
}

test('a Fraktion misprinted in one or two sessions is not a second party', () => {
  // the minutes write "Baues (FDP)" on 2019-12-11 and 2020-03-11, "(CDU)" everywhere else from 2004 to 2024;
  // Hildemann (SPD) has one stray CDU session in 2009
  expect(partiesOf('Robert Baues')).toEqual(['CDU'])
  expect(partiesOf('Michael Hildemann')).toEqual(['SPD'])
})
