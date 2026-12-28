import { describe, expect, test } from 'bun:test'

import { FIRST_DATE, GREMIEN, LAST_DATE, PARTIES, TOPICS, WP_SPAN } from '@/data'
import { decodeFilters, encodeFilters, initialFilters, rangeLabel, validateFilterSearch, type Filters } from '@/filters'

const roundTrip = (f: Filters) => {
  const enc = encodeFilters(f)
  const search = Object.fromEntries(Object.entries(enc).filter(([, v]) => v !== undefined))
  return decodeFilters(validateFilterSearch(search))
}

describe('URL filters', () => {
  test('defaults encode to an empty query string', () => {
    expect(Object.values(encodeFilters(initialFilters)).every(v => v === undefined)).toBe(true)
  })

  test('every party, topic and gremium survives a round trip', () => {
    const f: Filters = {
      from: '2010-01-01',
      to: '2014-12-31',
      parties: PARTIES.map((_, i) => i),
      topics: TOPICS.map((_, i) => i),
      gender: 1,
      gremien: GREMIEN.map((_, i) => i),
    }
    expect(roundTrip(f)).toEqual(f)
  })

  test('whole years are written as bare years', () => {
    const enc = encodeFilters({ ...initialFilters, from: '2010-01-01', to: '2014-12-31' })
    expect(enc.von).toBe('2010')
    expect(enc.bis).toBe('2014')
    expect(roundTrip({ ...initialFilters, from: '2010-03-05', to: '2011-07-01' })).toMatchObject({
      from: '2010-03-05',
      to: '2011-07-01',
    })
  })

  test('garbage is dropped, not thrown', () => {
    const f = decodeFilters({ von: 'gestern', bis: '20', fraktion: 'spd,nope,SPD', geschlecht: 'x', gremium: '999' })
    expect(f).toEqual({ ...initialFilters, parties: [PARTIES.indexOf('SPD')] })
    expect(decodeFilters({ von: '20' })).toEqual(initialFilters)
  })

  test('an inverted range falls back to the full range', () => {
    expect(decodeFilters({ von: '2020', bis: '2010' })).toMatchObject({ from: FIRST_DATE, to: LAST_DATE })
  })
})

test('rangeLabel names exact Wahlperioden and otherwise years', () => {
  expect(rangeLabel({ from: FIRST_DATE, to: LAST_DATE })).toBeNull()
  const [from, to] = [WP_SPAN.IX[0], WP_SPAN.X[1]]
  expect(rangeLabel({ from, to })).toBe('WP IX–X')
  expect(rangeLabel({ from: '2012-02-01', to: '2012-03-01' })).toBe('2012')
})
