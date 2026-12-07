import raw from './data/rat.json'

export type Session = {
  date: string
  year: number
  wp: string
  dur: number | null
  words: number | null
  hasMinutes: boolean
  pdf: string | null
  /** index into GREMIEN */
  gremium: number
}
/** gender: 0 = männlich, 1 = weiblich, -1 = unbekannt (aus der jüngsten Anrede Ratsherr/Ratsfrau im Protokoll) */
/** sb: sachkundige/r Bürger/in – sits in committees for a Fraktion but not in the Rat */
export type Member = { name: string; party: number; gender: -1 | 0 | 1; sb: boolean }

/** [kgrnr in the Ratsinformationssystem, name]; the Rat comes first */
export const GREMIEN = raw.gremien as [number, string][]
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

export const sessions: Session[] = raw.sessions.map(([d, wp, dur, words, prot, pdf, g]) => ({
  date: d as string,
  year: Number((d as string).slice(0, 4)),
  wp: wp as string,
  dur: dur as number | null,
  words: words as number | null,
  hasMinutes: prot === 1,
  pdf: (pdf as string | null) ?? null,
  gremium: g as number,
}))

/** "Rat" or the committee's name, for labels */
export const gremiumOf = (s: number) => GREMIUM_NAMES[sessions[s].gremium]

/** Public minutes (PDF) of a session in the Ratsinformationssystem, optionally at a page. */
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

/** [session, member, topic, page] – one entry per member per agenda item they spoke on; page of the minutes PDF */
export const speech = raw.speech as [number, number, number, number][]
/** [session, party[], topic, outcome] */
export const motions = raw.motions as [number, number[], number, number][]
/** [session, outcome, topic] */
export const votes = raw.votes as [number, number, number][]
/** [session, type, member|-1, party|-1, topic, page] */
export const disrupt = raw.disrupt as [number, number, number, number, number, number][]

export const YEARS = [...new Set(sessions.map(s => s.year))].sort((a, b) => a - b)
/** first and last session date (ISO) overall and per Wahlperiode */
export const FIRST_DATE = sessions.reduce((a, s) => (s.date < a ? s.date : a), sessions[0].date)
export const LAST_DATE = sessions.reduce((a, s) => (s.date > a ? s.date : a), sessions[0].date)
export const WP_SPAN: Record<string, [string, string]> = Object.fromEntries(
  WPS.map(w => {
    const ds = sessions.filter(s => s.wp === w).map(s => s.date)
    return [w, [ds.reduce((a, d) => (d < a ? d : a)), ds.reduce((a, d) => (d > a ? d : a))]]
  }),
)

/** Validated categorical order (CVD-safe adjacent pairs, light + dark). Piraten/Volt fold into neutral. */
export const partyColor = (p: number) => (p <= 6 ? `var(--p${p})` : 'var(--p-other)')
export const MAIN_PARTIES = [0, 1, 2, 3, 4, 5, 6]

export const GENDERS = [1, 0] as const
export const GENDER_LABEL: Record<number, string> = { 1: 'Frauen', 0: 'Männer' }
export const genderColor = (g: number) => (g === 1 ? 'var(--g1)' : g === 0 ? 'var(--g0)' : 'var(--p-other)')

/** URL-safe slug, e.g. "Hans-Peter Schlegelmilch" -> "hans-peter-schlegelmilch" */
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

/** A person can appear as several member entries (one per Fraktion they spoke for). */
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

/** Wahlperioden in which a Fraktion shows up at all (speech, motions, procedural events). */
export const partyWps: Set<string>[] = PARTIES.map(() => new Set<string>())
for (const [s, m] of speech) partyWps[members[m].party].add(sessions[s].wp)
for (const [s, ps] of motions) for (const p of ps) partyWps[p].add(sessions[s].wp)
for (const [s, , , p] of disrupt) if (p >= 0) partyWps[p].add(sessions[s].wp)
