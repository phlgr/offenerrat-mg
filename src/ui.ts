import { PARTY_SLUGS, people, personOf } from './data'

export const memberHref = (m: number) => `#/mitglied/${people[personOf[m]].slug}`
export const partyHref = (p: number) => `#/fraktion/${PARTY_SLUGS[p]}`
/** shared axis/grid props for all Recharts charts */
export const axis = {
  x: { tickLine: false, axisLine: { stroke: 'var(--border)' }, tickMargin: 6 },
  y: { tickLine: false, axisLine: false, width: 36 },
  grid: { vertical: false, stroke: 'var(--border)' },
} as const
