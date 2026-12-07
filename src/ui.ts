import { PARTY_SLUGS, people, personOf } from './data'

export const memberLink = (m: number) =>
  ({ to: '/mitglied/$slug', params: { slug: people[personOf[m]].slug } }) as const
export const partyLink = (p: number) => ({ to: '/fraktion/$slug', params: { slug: PARTY_SLUGS[p] } }) as const
export const axis = {
  x: { tickLine: false, axisLine: { stroke: 'var(--border)' }, tickMargin: 6 },
  y: { tickLine: false, axisLine: false, width: 36 },
  grid: { vertical: false, stroke: 'var(--border)' },
} as const
