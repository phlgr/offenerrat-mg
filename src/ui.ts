import type { CSSProperties } from 'react'

import { PARTY_SLUGS, people, personOf } from './data'

export const memberLink = (m: number) =>
  ({ to: '/mitglied/$slug', params: { slug: people[personOf[m]].slug } }) as const
export const partyLink = (p: number) => ({ to: '/fraktion/$slug', params: { slug: PARTY_SLUGS[p] } }) as const
export const axis = {
  x: { tickLine: false, axisLine: { stroke: 'var(--border)' }, tickMargin: 6 },
  y: { tickLine: false, axisLine: false, width: 36 },
  grid: { vertical: false, stroke: 'var(--border)' },
} as const

/** Fill for a cell on the sequential ramp (0 = --seq0, 1 = --seq1) and a text color with at least 4.5:1 contrast
 * in both themes. The thresholds come from the ramps in index.css: dark text on light fills up to 65 % (light theme)
 * or 58 % (dark theme), --seq-ink above. At 66 % neither reaches 4.5:1 on the light ramp, so that step snaps to 65 %.
 * Pair with the className `seqInk`. */
export function seqCell(k: number): CSSProperties {
  let pct = Math.round(Math.min(1, Math.max(0, k)) * 100)
  if (pct === 66) pct = 65
  return {
    background: `color-mix(in oklab, var(--seq1) ${pct}%, var(--seq0))`,
    ['--ink' as string]: pct >= 67 ? 'var(--seq-ink)' : 'var(--foreground)',
    ['--ink-dark' as string]: pct >= 59 ? 'var(--seq-ink)' : 'var(--foreground)',
  }
}
export const seqInk = 'text-(--ink) dark:text-(--ink-dark)'
