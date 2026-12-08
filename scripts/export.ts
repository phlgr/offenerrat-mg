import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { GREMIEN, RAT } from './gremien.ts'

type Records = {
  sessions: {
    id: string
    d: string
    g: number
    wp: string
    dur: number | null
    prot: boolean
    pdf: string | null
    words?: number
  }[]
  speech: [string, string, string, string, number][]
  motions: [
    string,
    string[],
    string,
    string,
    string,
    (string | null)?,
    (number | null)?,
    (string | null)?,
    (string | null)?,
    ([string, string] | null)?,
  ][]
  votes: [string, string, string][]
  disrupt: [string, string, string | null, string | null, string, number][]
  topics: string[]
  gremien: Record<string, string>
  gender: Record<string, 'm' | 'f' | null>
  role: Record<string, 'rat' | 'sb'>
  council?: [string, string | null, string][]
  silent?: [string, string, string][]
}

const [src, dst, ...want] = process.argv.slice(2)
if (!src || !dst) {
  console.error('usage: bun scripts/export.ts <records.json> <rat.json> [kgrnr …]')
  process.exit(2)
}
const r = JSON.parse(readFileSync(src, 'utf8')) as Records
// JSON.parse orders integer-like keys numerically, so take the order from gremien.ts.
const order = [...GREMIEN.keys()].map(String)
const rank = (g: string): number => (order.includes(g) ? order.indexOf(g) : order.length)
let GR = Object.keys(r.gremien).sort((a, b) => rank(a) - rank(b))
if (want.length) GR = GR.filter(g => want.includes(g))

function index<T>(xs: readonly T[], x: T): number {
  const i = xs.indexOf(x)
  if (i < 0) throw new Error(`${String(x)} is not in the list`)
  return i
}

// the session lists also announce upcoming sessions, so keep only those up to today
const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const S = r.sessions.filter(s => GR.includes(String(s.g)) && s.d <= today)
const keep = new Set(S.map(s => s.id))
const speech = r.speech.filter(x => keep.has(x[0]))
const motions = r.motions.filter(x => keep.has(x[0]))
const votes = r.votes.filter(x => keep.has(x[0]))
const disrupt = r.disrupt.filter(x => keep.has(x[0]))

const NO_PARTY = -1
const PARTIES = ['SPD', 'CDU', 'Grüne', 'Linke', 'FDP', 'AfD', 'FWG', 'Piraten', 'Volt', 'Andere']
const OUT = ['Einstimmig', 'Mehrheitlich', 'Abgelehnt', 'Kenntnisnahme', 'Vertagt', 'Sonstiges']
const DIS = [
  'Geschäftsordnungsantrag',
  'Getrennte/geheime Abstimmung beantragt',
  'Persönliche Erklärung',
  'Zwischenruf',
  'Ordnungsruf',
]
const T = r.topics
const si = new Map(S.map((s, i) => [s.id, i]))
const sessionIndex = (id: string): number => si.get(id) as number

const mem = new Map<string, number>()
const M: [string, number][] = []
function mi(n: string, p: string): number {
  const k = `${n}\u0000${p}`
  if (!mem.has(k)) {
    mem.set(k, M.length)
    M.push([n, index(PARTIES, p)])
  }
  return mem.get(k) as number
}

const transpose = <T>(rows: readonly T[][]): T[][] =>
  Array.from({ length: rows[0]?.length ?? 0 }, (_, j) => rows.map(row => row[j]))
const delta = (xs: readonly number[]): number[] => {
  if (!xs.length) return []
  const out = [xs[0]]
  for (let i = 1; i < xs.length; i++) out.push(xs[i] - xs[i - 1])
  return out
}
const pack = (rows: readonly number[][], keys: readonly string[]): Record<string, number[]> => {
  const cols = transpose(rows)
  cols[0] = delta(cols[0])
  return Object.fromEntries(keys.map((k, j) => [k, cols[j]]))
}

const speechRows = speech
  .filter(([, , p]) => PARTIES.includes(p))
  .map(([d, n, p, t, pg]) => [sessionIndex(d), mi(n, p), index(T, t), pg])
// b: the member of an antragstellende Fraktion who spoke first on the Antrag, -1 if none (before out.members, which
// mi() still extends)
const motionBy = motions.map(m => (m[9] && PARTIES.includes(m[9][1]) ? mi(m[9][0], m[9][1]) : -1))
const motionsRows = motions.map(([d, ps, t, c]): [number, number[], number, number] => [
  sessionIndex(d),
  ps.filter(p => PARTIES.includes(p)).map(p => PARTIES.indexOf(p)),
  index(T, t),
  index(OUT, c),
])
const votesRows = votes.map(([d, c, t]) => [sessionIndex(d), index(OUT, c), index(T, t)])
const disruptRows = disrupt.map(([d, ty, n, p, t, pg]) => [
  sessionIndex(d),
  index(DIS, ty),
  n && p && PARTIES.includes(p) ? mi(n, p) : -1,
  p && PARTIES.includes(p) ? PARTIES.indexOf(p) : -1,
  index(T, t),
  pg,
])
const silentRows = GR.includes(String(RAT))
  ? (r.silent ?? []).filter(([, p]) => PARTIES.includes(p)).map(([n, p, w]): [number, string] => [mi(n, p), w])
  : []
const sessionCols = transpose(
  S.map(s => [s.d, s.wp, s.dur, s.words ?? null, s.prot ? 1 : 0, s.pdf ?? null, GR.indexOf(String(s.g))]),
)

const out = {
  gremien: GR.map(g => [Number(g), r.gremien[g]]),
  parties: PARTIES,
  outcomes: OUT,
  disruptTypes: DIS,
  topics: T,
  sessions: {
    d: sessionCols[0],
    wp: sessionCols[1],
    dur: sessionCols[2],
    w: sessionCols[3],
    prot: sessionCols[4],
    pdf: sessionCols[5],
    g: sessionCols[6],
  },
  speech: pack(speechRows, ['s', 'm', 't', 'p']),
  motions: {
    s: delta(motionsRows.map(row => row[0])),
    p: motionsRows.map(row => row[1]),
    t: motionsRows.map(row => row[2]),
    o: motionsRows.map(row => row[3]),
    b: motionBy,
  },
  votes: pack(votesRows, ['s', 'o', 't']),
  disrupt: pack(disruptRows, ['s', 'ty', 'm', 'p', 't', 'pg']),
  members: [] as [string, number, number, number][],
  silent: { m: silentRows.map(row => row[0]), wp: silentRows.map(row => row[1]) },
  council: (r.council ?? []).map(([n, p, role]) => [n, p ? index(PARTIES, p) : NO_PARTY, role]),
}
const G = r.gender ?? {}
const ROLE = r.role ?? {}
out.members = M.map(([n, p]) => [n, p, G[n] === 'm' ? 0 : G[n] === 'f' ? 1 : -1, ROLE[n] === 'sb' ? 1 : 0])
writeFileSync(dst, JSON.stringify(out))
// titles, pages and Vorlagen of the Fraktionsanträge, in the order of out.motions: only the Anträge page loads them
const antraege = {
  title: motions.map(m => m[5] ?? null),
  page: motions.map(m => m[6] ?? null),
  // the Vorlage in the RIS (vo0050.asp?__kvonr=…) for Anträge taken from a session's agenda
  vorlage: motions.map(m => m[7] ?? null),
  kvonr: motions.map(m => (m[8] ? Number(m[8]) : null)),
}
writeFileSync(path.join(path.dirname(dst), 'antraege.json'), JSON.stringify(antraege))
console.log(
  Object.fromEntries(
    Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v.length : (Object.values(v)[0]?.length ?? 0)]),
  ),
)
