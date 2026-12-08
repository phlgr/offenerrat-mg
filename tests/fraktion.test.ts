import { describe, expect, test } from 'bun:test'

import { BLIP, partyOk, smoothSlips, wp } from '../scripts/fraktion'

type Timeline = readonly [date: string, party: string][]
type Smooth = (raw: Timeline) => [string, string][]

const MAX_SESSIONS = 9
const PARTIES = ['CDU', 'FDP', 'AfD']
const dateIn = (i: number, beforeAfD: boolean) => `${beforeAfD ? 2013 : 2015}-${String(i + 1).padStart(2, '0')}-01`

function* timelines(): Generator<Timeline> {
  for (let n = 1; n <= MAX_SESSIONS; n++)
    for (let boundary = 0; boundary <= n; boundary++)
      for (let code = 0; code < PARTIES.length ** n; code++) {
        const t: [string, string][] = []
        for (let i = 0, c = code; i < n; i++, c = Math.floor(c / PARTIES.length))
          t.push([dateIn(i, i < boundary), PARTIES[c % PARTIES.length]])
        if (t.every(([d, p]) => partyOk(p, wp(d)))) yield t
      }
}

const runs = (t: Timeline) => {
  const out: [from: number, to: number][] = []
  for (let i = 0; i < t.length;) {
    let j = i
    while (j < t.length && t[j][1] === t[i][1]) j++
    out.push([i, j])
    i = j
  }
  return out
}

const sandwiched = (t: Timeline, [i, j]: [number, number]) =>
  i > 0 &&
  j < t.length &&
  t[i - 1][1] === t[j][1] &&
  j - i <= BLIP &&
  t.slice(i, j).every(([d]) => partyOk(t[j][1], wp(d)))

const show = (t: Timeline) => t.map(([d, p]) => `${d} ${p}`).join(', ')

type Property = (raw: Timeline, out: Timeline) => string | null

const PROPERTIES: Record<string, Property> = {
  'keeps every session date in order': (raw, out) =>
    out.length === raw.length && out.every(([d], i) => d === raw[i][0]) ? null : 'dates changed',
  'never puts anyone in a Fraktion before it entered the Rat': (_, out) => {
    const bad = out.find(([d, p]) => !partyOk(p, wp(d)))
    return bad ? `${bad[1]} on ${bad[0]}` : null
  },
  'only assigns a Fraktion the minutes stated for that person': (raw, out) => {
    const bad = out.find(([, p]) => !raw.some(([, q]) => q === p))
    return bad ? `${bad[1]} on ${bad[0]} was never stated` : null
  },
  'keeps a Fraktionswechsel that lasts longer than a slip': (raw, out) => {
    const kept = runs(raw).filter(([i, j]) => j - i > BLIP)
    const lost = kept.find(([i, j]) => out.slice(i, j).some(([, p]) => p !== raw[i][1]))
    return lost ? `${raw[lost[0]][1]} for ${lost[1] - lost[0]} sessions from ${raw[lost[0]][0]} was rewritten` : null
  },
  'reads a Fraktion printed for at most two sessions between agreeing sessions as a slip': (raw, out) => {
    const slip = runs(raw).find(r => sandwiched(raw, r))
    if (!slip) return null
    const [i, j] = slip
    return out.slice(i, j).every(([, p]) => p === raw[j][1])
      ? null
      : `${raw[i][1]} from ${raw[i][0]} between ${raw[j][1]} sessions stayed`
  },
}

const NO_SLIP_LEFT: Property = (_, out) => {
  const slip = runs(out).find(r => sandwiched(out, r))
  return slip ? `${out[slip[0]][1]} on ${out[slip[0]][0]} is still a one-off between ${out[slip[1]][1]} sessions` : null
}

function counterexample(smooth: Smooth, property: Property): string | null {
  for (const raw of timelines()) {
    const out = smooth(raw)
    const why = property(raw, out)
    if (why) return `${why}\n  minutes: ${show(raw)}\n  result:  ${show(out)}`
  }
  return null
}

const sameWpNeighboursOnly: Smooth = raw =>
  raw.map(([d, p], i) => {
    const prev = i > 0 && wp(raw[i - 1][0]) === wp(d) ? raw[i - 1] : null
    const nxt = i + 1 < raw.length && wp(raw[i + 1][0]) === wp(d) ? raw[i + 1] : null
    return [d, prev && nxt && prev[1] === nxt[1] && nxt[1] !== p ? prev[1] : p]
  })

const majorityOfTheWp: Smooth = raw =>
  raw.map(([d]) => {
    const n = new Map<string, number>()
    for (const [e, q] of raw) if (wp(e) === wp(d)) n.set(q, (n.get(q) ?? 0) + 1)
    return [d, [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]
  })

describe(`Fraktion timeline, every timeline of up to ${MAX_SESSIONS} sessions over ${PARTIES.join(', ')}`, () => {
  for (const [name, property] of Object.entries(PROPERTIES))
    test(name, () => expect(counterexample(smoothSlips, property)).toBeNull())

  test.failing('leaves no one-off Fraktion after smoothing (open: alternating labels A B A B A keep one B)', () =>
    expect(counterexample(smoothSlips, NO_SLIP_LEFT)).toBeNull(),
  )
})

describe('the check rejects the timelines that shipped before', () => {
  test('#44: only one-session slips inside one Wahlperiode (Baues stayed CDU and FDP)', () => {
    const property = PROPERTIES['reads a Fraktion printed for at most two sessions between agreeing sessions as a slip']
    expect(counterexample(sameWpNeighboursOnly, property)).not.toBeNull()
    const baues: Timeline = [
      ['2019-09-25', 'CDU'],
      ['2019-12-11', 'FDP'],
      ['2020-03-11', 'FDP'],
      ['2020-06-24', 'CDU'],
    ]
    expect(property(baues, sameWpNeighboursOnly(baues))).not.toBeNull()
    expect(property(baues, smoothSlips(baues))).toBeNull()
  })

  test('94c2c18: the most frequent Fraktion of the Wahlperiode (Gutowski lost his switch to the FDP)', () => {
    const property = PROPERTIES['keeps a Fraktionswechsel that lasts longer than a slip']
    expect(counterexample(majorityOfTheWp, property)).not.toBeNull()
    const gutowski: Timeline = [
      ['2015-03-25', 'Piraten'],
      ['2015-06-24', 'Piraten'],
      ['2016-03-16', 'Piraten'],
      ['2016-06-22', 'Piraten'],
      ['2016-12-14', 'FDP'],
      ['2017-03-29', 'FDP'],
      ['2017-07-05', 'FDP'],
    ]
    expect(property(gutowski, majorityOfTheWp(gutowski))).not.toBeNull()
    expect(property(gutowski, smoothSlips(gutowski))).toBeNull()
  })
})
