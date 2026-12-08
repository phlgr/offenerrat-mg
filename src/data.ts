import raw from './data/rat.json'

const undoDelta = (d: number[]): number[] => {
  if (!d.length) return []
  const out = [d[0]]
  for (let i = 1; i < d.length; i++) out.push(out[i - 1] + d[i])
  return out
}
const unzip = (cols: unknown[][]): unknown[][] =>
  Array.from({ length: cols[0]?.length ?? 0 }, (_, i) => cols.map(c => c[i]))

export type Session = {
  date: string
  year: number
  wp: string
  dur: number | null
  words: number | null
  hasMinutes: boolean
  pdf: string | null
  gremium: number
}
export type Member = { name: string; party: number; gender: -1 | 0 | 1; sb: boolean }

export const GREMIEN = raw.gremien as [number, string][]
export const RAT_KGRNR = 83
export const RAT_INDEX = GREMIEN.findIndex(([kgrnr]) => kgrnr === RAT_KGRNR)
export const GREMIUM_NAMES = GREMIEN.map(g => g[1])
export const PARTIES: string[] = raw.parties
export const OUTCOMES: string[] = raw.outcomes
export const DISRUPT_TYPES: string[] = raw.disruptTypes
export const TOPICS: string[] = raw.topics
export const WPS = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI'] as const
export const WP_LABEL: Record<string, string> = {
  VI: 'VI · 1999–2004',
  VII: 'VII · 2004–09',
  VIII: 'VIII · 2009–14',
  IX: 'IX · 2014–20',
  X: 'X · 2020–25',
  XI: 'XI · seit 2025',
}

export const sessions: Session[] = unzip([
  raw.sessions.d,
  raw.sessions.wp,
  raw.sessions.dur,
  raw.sessions.w,
  raw.sessions.prot,
  raw.sessions.pdf,
  raw.sessions.g,
]).map(([d, wp, dur, words, prot, pdf, g]) => ({
  date: d as string,
  year: Number((d as string).slice(0, 4)),
  wp: wp as string,
  dur: dur as number | null,
  words: words as number | null,
  hasMinutes: prot === 1,
  pdf: (pdf as string | null) ?? null,
  gremium: g as number,
}))

export const gremiumOf = (s: number) => GREMIUM_NAMES[sessions[s].gremium]

export const minutesUrl = (s: number, page?: number) => {
  const id = sessions[s].pdf
  if (!id) return null
  return `https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi/getfile.asp?id=${id}&type=do${page ? `#page=${page}` : ''}`
}
export const members: Member[] = raw.members.map(([n, p, g, sb]) => ({
  name: n as string,
  party: p as number,
  gender: g as Member['gender'],
  sb: sb === 1,
}))

export const speech = unzip([undoDelta(raw.speech.s), raw.speech.m, raw.speech.t, raw.speech.p]) as [
  session: number,
  member: number,
  topic: number,
  page: number,
][]
export const motions = unzip([undoDelta(raw.motions.s), raw.motions.p, raw.motions.t, raw.motions.o]) as [
  session: number,
  parties: number[],
  topic: number,
  outcome: number,
][]
// the member who spoke first for each Antrag (see motions), -1 if the minutes name none
export const motionBy: number[] = raw.motions.b
export const votes = unzip([undoDelta(raw.votes.s), raw.votes.o, raw.votes.t]) as [
  session: number,
  outcome: number,
  topic: number,
][]
export const disrupt = unzip([
  undoDelta(raw.disrupt.s),
  raw.disrupt.ty,
  raw.disrupt.m,
  raw.disrupt.p,
  raw.disrupt.t,
  raw.disrupt.pg,
]) as [session: number, type: number, member: number, party: number, topic: number, page: number][]

export const silentWps: string[][] = members.map(() => [])
raw.silent.m.forEach((m, i) => silentWps[m].push(raw.silent.wp[i]))

export const YEARS = [...new Set(sessions.map(s => s.year))].sort((a, b) => a - b)
export const FIRST_DATE = sessions.reduce((a, s) => (s.date < a ? s.date : a), sessions[0].date)
export const LAST_DATE = sessions.reduce((a, s) => (s.date > a ? s.date : a), sessions[0].date)
export const WP_SPAN: Record<string, [string, string]> = Object.fromEntries(
  WPS.map(w => {
    const ds = sessions.filter(s => s.wp === w).map(s => s.date)
    return [w, [ds.reduce((a, d) => (d < a ? d : a)), ds.reduce((a, d) => (d > a ? d : a))]]
  }),
)

export const OTHER_PARTY = PARTIES.indexOf('Andere')
export const MAIN_PARTIES = [0, 1, 2, 3, 4, 5, 6]
export const partyColor = (p: number) => (MAIN_PARTIES.includes(p) ? `var(--p${p})` : 'var(--p-other)')

// outcomes of a Fraktionsantrag, folded into what a reader cares about: was it adopted?
export const OUTCOME_GROUPS = ['angenommen', 'abgelehnt', 'ohne Entscheidung'] as const
export type OutcomeGroup = (typeof OUTCOME_GROUPS)[number]
export const outcomeGroup = (o: number): OutcomeGroup =>
  o <= 1 ? 'angenommen' : o === 2 ? 'abgelehnt' : 'ohne Entscheidung'
export const OUTCOME_GROUP_COLOR: Record<OutcomeGroup, string> = {
  angenommen: 'var(--o0)',
  abgelehnt: 'var(--o1)',
  'ohne Entscheidung': 'var(--o3)',
}

export const GENDERS = [1, 0] as const
export const GENDER_LABEL: Record<number, string> = { 1: 'Frauen', 0: 'Männer' }
export const genderColor = (g: number) => (g === 1 ? 'var(--g1)' : g === 0 ? 'var(--g0)' : 'var(--p-other)')

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export const PARTY_SLUGS = PARTIES.map(slug)

export type Person = { slug: string; name: string; ids: number[] }
export const people: Person[] = (() => {
  const by = new Map<string, Person>()
  members.forEach((m, i) => {
    const p = by.get(m.name) ?? { slug: slug(m.name), name: m.name, ids: [] }
    p.ids.push(i)
    by.set(m.name, p)
  })
  return [...by.values()]
})()
export const personOf: number[] = (() => {
  const a: number[] = []
  people.forEach((p, i) =>
    p.ids.forEach(id => {
      a[id] = i
    }),
  )
  return a
})()

export const partyWps: Set<string>[] = PARTIES.map(() => new Set<string>())
for (const [s, m] of speech) partyWps[members[m].party].add(sessions[s].wp)
for (const [s, ps] of motions) for (const p of ps) partyWps[p].add(sessions[s].wp)
for (const [s, , , p] of disrupt) if (p >= 0) partyWps[p].add(sessions[s].wp)

export type Seat = { name: string; party: number; role: string; person: number | null }
const personByName = new Map(people.map((p, i) => [p.name, i]))
export const council: Seat[] = (raw.council as [string, number, string][]).map(([name, party, role]) => ({
  name,
  party,
  role,
  person: personByName.get(name) ?? null,
}))
