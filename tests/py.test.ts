import { describe, expect, test } from 'bun:test'

import {
  Counter,
  bisectRight,
  closeMatch,
  count,
  dumps,
  finditer,
  fullmatch,
  isUpper,
  match,
  maxBy,
  ratio,
  re,
  search,
  split,
  strip,
  sub,
} from '../scripts/lib/py'

describe('re', () => {
  test('\\w is Unicode-aware: umlauts are one word, ß is a word char', () => {
    expect(fullmatch(re('\\w+'), 'Müller')).toBe(true)
    expect(fullmatch(re('\\w'), 'ß')).toBe(true)
    expect(finditer(re('\\b\\w+\\b'), 'Bürger Müller Straße 123').map(m => m[0])).toEqual([
      'Bürger',
      'Müller',
      'Straße',
      '123',
    ])
  })

  test('\\b sees word boundaries around umlauts', () => {
    expect(fullmatch(re('\\bBürger\\b'), 'Bürger')).toBe(true)
    expect(search(re('\\bBürger\\b'), 'Bürgerhaus')).toBeNull()
  })

  test('\\s matches non-breaking space', () => {
    expect(search(re('\\s'), 'a\u00a0b')).not.toBeNull()
    expect(finditer(re('\\s'), ' \t\n\u0085\u00a0').map(m => m[0])).toEqual([' ', '\t', '\n', '\u0085', '\u00a0'])
  })
})

describe('re functions', () => {
  test('match anchors at pos', () => {
    expect(match(re('\\d+'), 'ab12', 2)?.[0]).toBe('12')
    expect(match(re('\\d+'), 'ab12', 1)).toBeNull()
    expect(match(re('\\w+'), 'Müllerstraße 123')?.[0]).toBe('Müllerstraße')
  })

  test('search finds the first match', () => {
    expect(search(re('\\d+'), 'Müllerstraße 123')?.[0]).toBe('123')
    expect(search(re('\\d+'), 'abc')).toBeNull()
  })

  test('finditer and count', () => {
    expect(finditer(re('\\w+'), 'a b c').map(m => m[0])).toEqual(['a', 'b', 'c'])
    expect(count(re('\\w+'), 'a b c')).toBe(3)
    expect(count(re('\\w+'), '')).toBe(0)
  })

  test('sub replaces every match with a literal', () => {
    expect(sub(re('\\d+'), 'X', 'a1b22c333')).toBe('aXbXcX')
  })

  test('fullmatch requires the whole string to match', () => {
    expect(fullmatch(re('\\w+'), 'abc')).toBe(true)
    expect(fullmatch(re('\\w+'), 'abc ')).toBe(false)
    expect(fullmatch(re('\\d+'), '123')).toBe(true)
  })
})

describe('strip and split', () => {
  test('strip removes surrounding whitespace like str.strip()', () => {
    expect(strip('  x  ')).toBe('x')
    expect(strip('   ')).toBe('')
    expect(strip(' \u00a0 x \u00a0 ')).toBe('x')
  })

  test('split runs of whitespace like str.split()', () => {
    expect(split('  a  b  c  ')).toEqual(['a', 'b', 'c'])
    expect(split('   ')).toEqual([])
    expect(split('a\u00a0b\u00a0c')).toEqual(['a', 'b', 'c'])
  })
})

describe('isUpper', () => {
  test('needs at least one cased char and no lower-case one', () => {
    expect(isUpper('ABC')).toBe(true)
    expect(isUpper('ÄBC')).toBe(true)
    expect(isUpper('ÄÖÜ')).toBe(true)
    expect(isUpper('ABC1')).toBe(true)
    expect(isUpper('abc')).toBe(false)
    expect(isUpper('Äbc')).toBe(false)
    expect(isUpper('123')).toBe(false)
    expect(isUpper('')).toBe(false)
  })
})

describe('bisectRight', () => {
  test('insertion point after equal values', () => {
    const a = [1, 2, 2, 2, 3]
    expect(bisectRight(a, 0)).toBe(0)
    expect(bisectRight(a, 1)).toBe(1)
    expect(bisectRight(a, 2)).toBe(4)
    expect(bisectRight(a, 3)).toBe(5)
    expect(bisectRight(a, 4)).toBe(5)
  })
})

describe('maxBy', () => {
  test('returns the first element with the largest key', () => {
    const items = [
      { n: 3, tag: 'a' },
      { n: 3, tag: 'b' },
      { n: 2, tag: 'c' },
    ]
    expect(maxBy(items, x => x.n)).toBe(items[0])
  })
})

describe('Counter', () => {
  test('mostCommon keeps insertion order among equal counts', () => {
    const c = new Counter<string>()
    for (const ch of 'abracadabra') c.add(ch)
    expect(c.mostCommon()).toEqual([
      ['a', 5],
      ['b', 2],
      ['r', 2],
      ['c', 1],
      ['d', 1],
    ])
    expect(c.mostCommon(2)).toEqual([
      ['a', 5],
      ['b', 2],
    ])
    expect(c.top()).toBe('a')
  })

  test('ties keep insertion order', () => {
    const c = new Counter<string>()
    c.add('x')
    c.add('y')
    expect(c.mostCommon()).toEqual([
      ['x', 1],
      ['y', 1],
    ])
  })
})

describe('ratio', () => {
  test('equals difflib.SequenceMatcher(None, a, b).ratio()', () => {
    expect(ratio('abcd', 'bcde')).toBe(0.75)
    expect(ratio('', '')).toBe(1)
    expect(ratio('a', 'a')).toBe(1)
    expect(ratio('abc', 'xyz')).toBe(0)
    expect(ratio('', 'abc')).toBe(0)
    expect(ratio('abc', '')).toBe(0)
    expect(ratio('Müller', 'Muller')).toBe(0.8333333333333334)
  })
})

describe('closeMatch', () => {
  const poss = ['apple', 'banana', 'grape', 'pineapple', 'appel']

  test('equals difflib.get_close_matches(word, poss, n=1, cutoff)[0]', () => {
    expect(closeMatch('appel', poss, 0.6)).toBe('appel')
    expect(closeMatch('app', poss, 0.6)).toBe('apple')
    expect(closeMatch('apples', poss, 0.6)).toBe('apple')
    expect(closeMatch('grapex', poss, 0.6)).toBe('grape')
    expect(closeMatch('zzz', poss, 0.6)).toBeUndefined()
  })
})

describe('dumps', () => {
  test('equals json.dumps(v, ensure_ascii=False)', () => {
    expect(dumps({ a: [1, 'ä', null] })).toBe('{"a": [1, "ä", null]}')
    expect(dumps([1, 2, 3])).toBe('[1, 2, 3]')
    expect(dumps({ key: 'value', n: 0 })).toBe('{"key": "value", "n": 0}')
    expect(dumps({ b: true, c: false })).toBe('{"b": true, "c": false}')
    expect(dumps({ nested: { x: [1, 'y'] } })).toBe('{"nested": {"x": [1, "y"]}}')
    expect(dumps({ umlaut: 'Müller', eszett: 'ß' })).toBe('{"umlaut": "Müller", "eszett": "ß"}')
    expect(dumps([])).toBe('[]')
    expect(dumps({})).toBe('{}')
    expect(dumps('just a string')).toBe('"just a string"')
    expect(dumps(3.5)).toBe('3.5')
    expect(dumps(null)).toBe('null')
  })
})
