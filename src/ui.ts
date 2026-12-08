import type { CSSProperties } from 'react'

import type { ChartConfig } from '@/components/ui/chart'

import { PARTY_SLUGS, people, personOf } from './data'

export const personLink = (pi: number) => ({ to: '/mitglied/$slug/', params: { slug: people[pi].slug } }) as const
export const memberLink = (m: number) => personLink(personOf[m])
export const partyLink = (p: number) => ({ to: '/fraktion/$slug/', params: { slug: PARTY_SLUGS[p] } }) as const
export const axis = {
  x: { tickLine: false, axisLine: { stroke: 'var(--border)' }, tickMargin: 6 },
  y: { tickLine: false, axisLine: false, width: 36 },
  grid: { vertical: false, stroke: 'var(--border)' },
} as const
export const labels = (keys: string[]): ChartConfig => Object.fromEntries(keys.map(k => [k, { label: k }]))
export const yearLabel = (_: unknown, p: readonly { payload?: { year?: number } }[]) => p[0]?.payload?.year

const LIGHT_INK_FROM = 67
const DARK_INK_FROM = 59
const NO_INK_PASSES = 66

export function seqCell(k: number): CSSProperties {
  let pct = Math.round(Math.min(1, Math.max(0, k)) * 100)
  if (pct === NO_INK_PASSES) pct = NO_INK_PASSES - 1
  return {
    background: `color-mix(in oklab, var(--seq1) ${pct}%, var(--seq0))`,
    ['--ink' as string]: pct >= LIGHT_INK_FROM ? 'var(--seq-ink)' : 'var(--foreground)',
    ['--ink-dark' as string]: pct >= DARK_INK_FROM ? 'var(--seq-ink)' : 'var(--foreground)',
  }
}
export const seqInk = 'text-(--ink) dark:text-(--ink-dark)'
