import { TOPICS, members, people, sessions, speech } from './data'

export const nf = new Intl.NumberFormat('de-DE')
export const pf = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 })
export const fmtPct = (x: number) => `${Math.round(x * 100)} %`
export const fmtDate = (d: string) => d.split('-').reverse().join('.')
export const fmtMonth = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`
export const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`
}
export const fmtLift = (x: number) => `×${x.toFixed(1).replace('.', ',')}`

export const substantive = (i: number) => !TOPICS[i].startsWith('Rat,') && TOPICS[i] !== 'Sonstiges'

export function topicCounts(rows: Iterable<{ 2: number }>) {
  const c = TOPICS.map(() => 0)
  for (const r of rows) c[r[2]]++
  return c
}

export function shares(counts: number[]) {
  const sum = counts.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)
  return counts.map((v, i) => (substantive(i) && sum ? v / sum : 0))
}

export function focusTopic(mine: number[], base: number[], min = 3): number | null {
  const a = shares(mine),
    b = shares(base)
  let best: number | null = null,
    bestLift = 0
  a.forEach((s, i) => {
    if (!substantive(i) || mine[i] < min || !b[i]) return
    const l = s / b[i]
    if (l > bestLift) {
      bestLift = l
      best = i
    }
  })
  return best
}

export function yearSpan(sessionIdx: Iterable<number>) {
  let lo = Infinity,
    hi = -Infinity
  for (const s of sessionIdx) {
    const y = sessions[s].year
    if (y < lo) lo = y
    if (y > hi) hi = y
  }
  return lo === Infinity ? null : ([lo, hi] as [number, number])
}
export const spanLabel = (s: [number, number] | null) => (s ? (s[0] === s[1] ? `${s[0]}` : `${s[0]}–${s[1]}`) : '–')

export function cosine(a: number[], b: number[]) {
  let d = 0,
    x = 0,
    y = 0
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i]
    x += a[i] * a[i]
    y += b[i] * b[i]
  }
  return x && y ? d / Math.sqrt(x * y) : 0
}

/** People who spoke for more than one Fraktion, as written in the minutes. A spell counts only with Wortmeldungen in
 * at least `min` sessions, and the spells must follow one another without overlap: a single session under another
 * Fraktion is far more often a misattribution than a switch. */
export function partySwitches(min = 2) {
  const seen = members.map(() => new Set<number>())
  for (const [s, m] of speech) seen[m].add(s)
  const out: { person: number; spells: { party: number; from: string; to: string; n: number }[] }[] = []
  people.forEach((p, person) => {
    const spells = p.ids
      .filter(id => seen[id].size >= min)
      .map(id => {
        const dates = [...seen[id]].map(s => sessions[s].date).sort()
        return { party: members[id].party, from: dates[0], to: dates[dates.length - 1], n: dates.length }
      })
      .sort((a, b) => a.from.localeCompare(b.from))
    if (spells.length < 2) return
    if (spells.some((sp, i) => i > 0 && sp.from <= spells[i - 1].to)) return
    out.push({ person, spells })
  })
  return out.sort((a, b) => b.spells[b.spells.length - 1].to.localeCompare(a.spells[a.spells.length - 1].to))
}
