import { expect, test } from 'bun:test'

import { GREMIEN, RAT_INDEX } from '@/data'
import { layout } from '@/lib/seats'

test('the seat layout places every seat at a finite, distinct spot for any council size', () => {
  for (let n = 1; n <= 100; n++) {
    const pts = layout(n)
    expect(pts).toHaveLength(n)
    for (const p of pts) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
    expect(new Set(pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)).size).toBe(n)
  }
})

test('RAT_INDEX points at the Rat (kgrnr 83)', () => {
  expect(GREMIEN[RAT_INDEX][0]).toBe(83)
})
