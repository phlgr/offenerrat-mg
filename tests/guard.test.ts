import { expect, test } from 'bun:test'

import { code, judge, type Records } from '../scripts/guard'

const NONE = { failed: [], problems: [] }
const RAT = '2026-10-14#83_1'
const AUS = '2026-11-03#76_2'
const OPEN = '2026-12-16#83_3'

/** one session: n speeches, n votes and n × 100 words */
type Spec = { n: number; pdf: string | null; name?: string }
function records(specs: Record<string, Spec>, council = 70): Records {
  const rows = Object.entries(specs).flatMap(([sid, { n, name = 'Anna Beispiel' }]) =>
    Array.from({ length: n }, () => [sid, name, 'SPD'] as [string, string, string]),
  )
  return {
    sessions: Object.entries(specs).map(([id, { n, pdf }]) => ({
      id,
      d: id.slice(0, 10),
      g: Number(id.slice(11, 13)),
      prot: pdf !== null,
      pdf,
      words: n * 100,
    })),
    speech: rows,
    votes: rows.map(([sid]) => [sid]),
    motions: [],
    disrupt: [],
    council: Array.from({ length: council }),
  }
}
const base = { [RAT]: { n: 40, pdf: '10' }, [AUS]: { n: 10, pdf: '11' }, [OPEN]: { n: 0, pdf: null } }
const old = records(base)
const changed = (specs: Record<string, Spec>) => records({ ...base, ...specs })

test('unchanged data has nothing to report', () => {
  expect(judge(old, old, NONE)).toEqual({ changes: [], holds: [], warnings: [] })
})

test('new sessions and minutes published later for an older meeting pass', () => {
  const v = judge(old, changed({ [OPEN]: { n: 45, pdf: '12' }, '2027-02-02#76_4': { n: 0, pdf: null } }), NONE)
  expect(v.holds).toEqual([])
  expect(v.changes).toEqual([
    '1 neue Sitzungstermine',
    'Rat 16.12.2026 (3): neue Niederschrift (45 Wortmeldungen, 45 Abstimmungen)',
  ])
})

test('a cancelled meeting without minutes may disappear, one with minutes may not', () => {
  const { [OPEN]: _open, ...cancelled } = base
  expect(judge(old, records(cancelled), NONE).holds).toEqual([])
  const { [RAT]: _rat, ...lost } = base
  expect(judge(old, records(lost), NONE).holds).toEqual(['Rat 14.10.2026 (1): Sitzung verschwunden'])
  expect(judge(old, changed({ [RAT]: { n: 0, pdf: null } }), NONE).holds).toEqual([
    'Rat 14.10.2026 (1): Niederschrift verschwunden',
  ])
})

test('a single speech or vote lost from the same document is held', () => {
  const { holds } = judge(old, changed({ [RAT]: { n: 39, pdf: '10' } }), NONE)
  expect(holds).toHaveLength(1)
  expect(holds[0]).toContain('Wortmeldungen 40 → 39')
  expect(holds[0]).toContain('Abstimmungen 40 → 39')
})

test('a new document explains a small loss, not a large one', () => {
  expect(judge(old, changed({ [RAT]: { n: 38, pdf: '99' } }), NONE).holds).toEqual([])
  expect(judge(old, changed({ [RAT]: { n: 20, pdf: '99' } }), NONE).holds).toHaveLength(1)
})

test('implausible new minutes are held', () => {
  const holds = (sid: string, n: number) => judge(old, changed({ [sid]: { n, pdf: '12' } }), NONE).holds.join()
  expect(holds(OPEN, 0)).toContain('nur 0 Wörter')
  expect(holds(OPEN, 61)).toContain('61 Wortmeldungen, bisheriger Höchstwert 40')
  expect(holds(OPEN, 60)).toBe('')
  const silent = changed({ [OPEN]: { n: 30, pdf: '12' } })
  silent.speech = silent.speech.filter(([sid]) => sid !== OPEN)
  expect(judge(old, silent, NONE).holds.join()).toContain('0 Wortmeldungen und 30 Abstimmungen')
})

test('speeches that move to someone else in unchanged minutes are reported, many are held', () => {
  const few = judge(old, changed({ [AUS]: { n: 10, pdf: '11', name: 'Bea Muster' } }), NONE)
  expect(few.holds).toEqual([])
  expect(few.changes.join()).toContain('10 ältere Wortmeldungen')
  expect(judge(old, changed({ [RAT]: { n: 40, pdf: '10', name: 'Bea Muster' } }), NONE).holds).toHaveLength(1)
})

test('a shrunken council and a failed Gremium are held, a single missing document only warns', () => {
  expect(judge(old, records(base, 50), NONE).holds).toEqual(['Der aktuelle Rat hat 50 statt 70 Mitglieder'])
  const v = judge(old, old, { failed: [76], problems: ['Rat 14.10.2026: Tagesordnung nicht geladen'] })
  expect(v.holds).toEqual(['Hauptausschuss: Abruf aus dem Ratsinformationssystem fehlgeschlagen'])
  expect(v.warnings).toHaveLength(1)
})

test('a code accepts exactly the findings it was made for, in any order', () => {
  expect(code(['a', 'b'])).toBe(code(['b', 'a']))
  expect(code(['a', 'b'])).not.toBe(code(['a', 'b', 'c']))
})
