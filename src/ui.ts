import { PARTY_SLUGS, people, personOf } from './data'

export const memberHref = (m: number) => `#/mitglied/${people[personOf[m]].slug}`
export const partyHref = (p: number) => `#/fraktion/${PARTY_SLUGS[p]}`
export const tooltipStyle = { contentStyle: { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }, labelStyle: { color: 'var(--fg)', fontWeight: 600 }, itemStyle: { padding: 0 } }
