import { TOPICS, sessions } from './data'

export const nf = new Intl.NumberFormat('de-DE')
export const fmtPct = (x: number) => `${Math.round(x * 100)} %`
export const fmtDate = (d: string) => d.split('-').reverse().join('.')
/** '2016-12-14' -> '12/2016' */
export const fmtMonth = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`
export const fmtLift = (x: number) => `×${x.toFixed(1).replace('.', ',')}`

/** topics that say something about content (not procedure / unclassified) */
export const substantive = (i: number) => !TOPICS[i].startsWith('Rat,') && TOPICS[i] !== 'Sonstiges'

export function topicCounts(rows: Iterable<{ 2: number }>) {
  const c = TOPICS.map(() => 0)
  for (const r of rows) c[r[2]]++
  return c
}

/** share of each substantive topic among substantive activity */
export function shares(counts: number[]) {
  const sum = counts.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)
  return counts.map((v, i) => (substantive(i) && sum ? v / sum : 0))
}

/** Topic that is most over-represented vs. a baseline (needs ≥ min mentions). */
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
