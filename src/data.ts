import raw from './data/rat.json'

export type Session = { date: string; year: number; wp: string; dur: number | null; words: number | null; hasMinutes: boolean }
export type Member = { name: string; party: number }

export const PARTIES: string[] = raw.parties
export const OUTCOMES: string[] = raw.outcomes
export const DISRUPT_TYPES: string[] = raw.disruptTypes
export const TOPICS: string[] = raw.topics
export const WPS = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI'] as const
export const WP_LABEL: Record<string, string> = {
  VI: 'VI · 1999–2004', VII: 'VII · 2004–09', VIII: 'VIII · 2009–14', IX: 'IX · 2014–20', X: 'X · 2020–25', XI: 'XI · seit 2025',
}

export const sessions: Session[] = raw.sessions.map(([d, wp, dur, words, prot]) => ({
  date: d as string, year: Number((d as string).slice(0, 4)), wp: wp as string,
  dur: dur as number | null, words: words as number | null, hasMinutes: prot === 1,
}))
export const members: Member[] = raw.members.map(([n, p]) => ({ name: n as string, party: p as number }))

/** [session, member, topic] – one entry per member per agenda item they spoke on */
export const speech = raw.speech as [number, number, number][]
/** [session, party[], topic, outcome] */
export const motions = raw.motions as [number, number[], number, number][]
/** [session, outcome, topic] */
export const votes = raw.votes as [number, number, number][]
/** [session, type, member|-1, party|-1, topic] */
export const disrupt = raw.disrupt as [number, number, number, number, number][]

export const YEARS = [...new Set(sessions.map(s => s.year))].sort((a, b) => a - b)

/** Validated categorical order (CVD-safe adjacent pairs, light + dark). Piraten/Volt fold into neutral. */
export const partyColor = (p: number) => (p <= 6 ? `var(--p${p})` : 'var(--p-other)')
export const MAIN_PARTIES = [0, 1, 2, 3, 4, 5, 6]
