import { closeMatch, Counter, getOr, isUpper, match, ratio, re, search, split, strip, sub } from './lib/py.ts'

export const TITLE = re(
  String.raw`\b(RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Bürgermeister(?:in)?|Bgm\.?|[Ss]achkundige[rn]? Bürger(?:in)?|sachk\. Bürger(?:in)?|s\.\s?B\.|sB|SB)(?=\s)`,
)
export type Gender = 'm' | 'f'
export const GENDER: ReadonlyMap<string, Gender> = new Map([
  ['RH', 'm'],
  ['Rh.', 'm'],
  ['Ratsherr', 'm'],
  ['Bürgermeister', 'm'],
  ['Bgm', 'm'],
  ['Bgm.', 'm'],
  ['RF', 'f'],
  ['Rf.', 'f'],
  ['Ratsfrau', 'f'],
  ['Bürgermeisterin', 'f'],
  ['sachkundiger Bürger', 'm'],
  ['Sachkundiger Bürger', 'm'],
  ['sachkundige Bürgerin', 'f'],
  ['Sachkundige Bürgerin', 'f'],
  ['sachk. Bürgerin', 'f'],
])

export function isSb(title: string): boolean {
  const t = title.toLowerCase()
  return t.startsWith('sachk') || t.startsWith('sb') || t.startsWith('s.')
}

const END = re(
  String.raw`^\s*(Verwaltung|Von der Verwaltung|Schriftf|Tagesordnung|Protokollf|Gäste|Presse|Sachkundige|Diskussionsteilnehmer)`,
  'm',
)
const END_SB = re(
  String.raw`^\s*(Verwaltung|Von der Verwaltung|Schriftf|Tagesordnung|Protokollf|Gäste|Presse|Diskussionsteilnehmer)`,
  'm',
)
const LABEL = re(
  String.raw`^(?:(?:Vorsitz\w*|Mitglied\w*|Ratsherr|Ratsfrau|Ratsmitglied|(?:Ober)?[Bb]ürgermeister(?:in)?|Bürgerm\.|stellv\.|MdL|MdB|MdEP)\s+)+`,
)
const TAIL = re(String.raw`\s+(?:MdL|MdB|MdEP|(?:ab|bis)\b.*|[-–]\s*Stellv.*)$`)
const W = String.raw`[A-ZÄÖÜ][\wäöüßéè'\-]+`
const NAME = re(String.raw`^(Dr\.\s+)?((?:${W}\s+){1,3})((?:(?:von|van|de|der|den|zu|ter)\s+)*${W})$`)
const COUNCIL = re(
  String.raw`^(?:(?:Herr|Frau|Vorsitz\w*|stellv\.)\s+)*(?:Ratsherr|Ratsfrau|Ratsmitglied|(?:Ober)?[Bb]ürgermeister(?:in)?|Bürgerm\.|RH|RF)\s`,
)
const COLUMNS = re(String.raw`\s{3,}`)
const SALUTATION = re(String.raw`^(?:Herr|Frau)\s+(?=[A-ZÄÖÜ])`)
const SALUTED = re(String.raw`(Herr|Frau)\s`)
const NOT_FIRST = new Set([
  'Herr',
  'Frau',
  'Anwesende',
  'Ende',
  'Beginn',
  'Mitglied',
  'Vorsitzender',
  'Sachkundige',
  'Sachkundiger',
  'Beratende',
  'Beratendes',
])

export type Person = [first: string[], last: string, dr: boolean]

export const spelling = (first: readonly string[], last: string): string => `${first.join(' ')}\u0000${last}`

/** splits a name from records.json the way roster() split it */
export function person(name: string): Person {
  const m = match(NAME, name)
  if (!m) throw new Error(`not a name: ${name}`)
  return [split(m[2]), m[3], false]
}

export function roster(raw: string, only?: 'council' | 'sb', sal?: Map<string, Gender>): Person[] {
  const found = [raw.indexOf('Anwesend'), raw.indexOf('Vorsitz')].filter(j => j >= 0)
  if (!found.length) return []
  const i = Math.min(...found)
  let t = raw.slice(i, i + 9000)
  const m = search(only === 'sb' ? END_SB : END, t)
  if (m) t = t.slice(0, m.index)
  const out: Person[] = []
  for (const line of t.split('\n')) {
    for (const chunk of strip(line).split(COLUMNS)) {
      const council = !!match(COUNCIL, strip(chunk))
      if ((only === 'council' && !council) || (only === 'sb' && council)) continue
      const c = sub(TAIL, '', sub(LABEL, '', sub(SALUTATION, '', strip(chunk))))
      const mm = match(NAME, c)
      if (!mm) continue
      const first = split(mm[2]).filter(w => w !== 'Dr')
      const last = mm[3]
      if (!first.length) continue
      if (NOT_FIRST.has(first[0]) || last.startsWith('Bürger')) continue
      if ([...first, last].some(w => isUpper(w) && w.length > 1)) continue
      const dr = !!mm[1]
      if (!out.some(([f, l, d]) => l === last && d === dr && spelling(f, l) === spelling(first, last)))
        out.push([first, last, dr])
      const ms = match(SALUTED, strip(chunk))
      if (sal && ms) sal.set(spelling(first, last), ms[1] === 'Herr' ? 'm' : 'f')
    }
  }
  return out
}

const NICK: ReadonlyMap<string, readonly string[]> = new Map([
  ['Ulla', ['Ursula']],
  ['Friedhelm', ['Friedrich', 'Wilhelm']],
  ['Hennig', ['Henning']],
])

export function fold(s: string): string {
  return s.toLowerCase().replaceAll('ß', 'ss').replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue')
}

function sameSurname(a: string, b: string): boolean {
  a = fold(a)
  b = fold(b)
  return a === b || b.split('-').includes(a) || a.split('-').includes(b)
}

function givenSet(first: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const f of first) for (const part of f.split('-')) for (const n of NICK.get(part) ?? [part]) out.add(n)
  return out
}

const isSubset = (a: Set<string>, b: Set<string>): boolean => [...a].every(x => b.has(x))

const TOK = re(
  String.raw`\s*(Dr\.|[A-ZÄÖÜ]\.(?:-[A-ZÄÖÜ]\.)?|(?:(?:von|van|de|der|den|zu|ter)\s+)*` + W + String.raw`|,)`,
)
const PARTYWORD = re(String.raw`^(?:AfD|Grüne|Grünen|Bündnis|Linke|Piraten|Volt|Fraktion|Ratsfraktion)$`)
const STOP = new Set([
  'sB',
  'SB',
  'RH',
  'RF',
  'Rh',
  'Rf',
  'Ratsherr',
  'Ratsfrau',
  'Herr',
  'Frau',
  'Bürgermeister',
  'Bürgermeisterin',
  'Oberbürgermeister',
  'Stellvertreter',
])
const WP_ORDER = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI']

type Seat = [given: Set<string>, last: string, dr: boolean]
type Pool = Map<string, Seat>

export type Status = 'none' | 'unknown' | 'ambiguous' | 'resolved'

export class Resolver {
  wpOf: (iso: string) => string
  canon = new Map<string, [string[], string]>()
  display = new Map<string, string>()
  given = new Map<string, Set<string>>()
  sess = new Map<string, Pool>()
  wp = new Map<string, Pool>()
  all: Pool = new Map()
  gender = new Map<string, Counter<Gender>>()
  party = new Map<string, Counter<string>>()
  dated = new Map<string, Map<string, Counter<string>>>()
  stats = new Counter<string>()
  status: Status = 'none'

  /** known: people already told apart, who keep exactly this spelling
   * listed: further spellings to match to people, such as a member list; being listed is not attendance */
  constructor(
    rosters: Map<string, Person[]>,
    wpOf: (iso: string) => string,
    known: readonly Person[] = [],
    listed: readonly Person[] = [],
  ) {
    this.wpOf = wpOf
    const fixed = new Set(known.map(([f, l]) => spelling(f, l)))
    const seen = new Counter<string>()
    const names = new Map<string, [string[], string]>()
    const together = new Map<string, Set<string>>()
    for (const r of rosters.values()) {
      const ks = r.map(([f, l]) => spelling(f, l))
      r.forEach(([f, l]) => names.set(spelling(f, l), [f, l]))
      for (const k of ks) {
        seen.add(k)
        const s = getOr(together, k, () => new Set())
        for (const x of ks) s.add(x)
      }
    }
    for (const [f, l] of [...known, ...listed]) names.set(spelling(f, l), [f, l])
    const canonical: string[] = []
    const byCount = [...new Set([...seen.keys(), ...listed.map(([f, l]) => spelling(f, l)), ...fixed])].sort(
      (a, b) => seen.count(b) - seen.count(a),
    )
    for (const k of [...byCount.filter(x => fixed.has(x)), ...byCount.filter(x => !fixed.has(x))]) {
      const [kf, kl] = names.get(k) as [string[], string]
      const c = fixed.has(k)
        ? undefined
        : canonical.find(other => {
            const [cf, cl] = names.get(other) as [string[], string]
            const gk = givenSet(kf)
            const gc = givenSet(cf)
            return (
              sameSurname(cl, kl) &&
              !together.get(other)?.has(k) &&
              (isSubset(gk, gc) || isSubset(gc, gk) || kf[0] === cf[0])
            )
          })
      if (c === undefined) canonical.push(k)
      this.canon.set(k, names.get(c ?? k) as [string[], string])
    }
    for (const [k, c] of this.canon) {
      const g = getOr(this.given, Resolver.key(c), () => new Set())
      const [kf] = names.get(k) as [string[], string]
      for (const x of givenSet(kf)) g.add(x)
      for (const x of kf) g.add(x)
    }
    for (const c of canonical) {
      const [f, l] = names.get(c) as [string[], string]
      this.display.set(Resolver.key([f, l]), `${f.join(' ')} ${l}`)
    }
    for (const [iso, r] of rosters) {
      const d: Pool = new Map()
      for (const [f, l, dr] of r) {
        const k = Resolver.key(this.canon.get(spelling(f, l)) as [string[], string])
        d.set(k, [this.given.get(k) as Set<string>, l, dr])
      }
      this.sess.set(iso, d)
      const w = getOr(this.wp, wpOf(iso), () => new Map())
      for (const [k, v] of d) {
        w.set(k, v)
        this.all.set(k, v)
      }
    }
  }

  static key([first, last]: readonly [readonly string[], string]): string {
    return `${first.join(' ')} ${last}`
  }

  name(k: string): string {
    return this.display.get(k) ?? k
  }

  partyIn(k: string, wp: string): Counter<string> {
    return getOr(this.party, `${k}\u0000${wp}`, () => new Counter())
  }

  observeParty(k: string, iso: string, party: string): void {
    this.partyIn(k, this.wpOf(iso)).add(party)
    getOr(
      getOr(this.dated, k, () => new Map()),
      iso,
      () => new Counter(),
    ).add(party)
  }

  genderOf(k: string): Counter<Gender> {
    return getOr(this.gender, k, () => new Counter())
  }

  uniqueSurname(w: string): string | null {
    const ks = [...this.all].filter(([, [, l]]) => sameSurname(l, w)).map(([k]) => k)
    return ks.length === 1 ? ks[0] : null
  }

  nearSurname(iso: string, word: string, party?: string | null): string | null {
    const w = fold(word)
    const close = (surname: string): boolean => {
      const l = fold(surname)
      if (Math.abs(l.length - w.length) > 1 || Math.min(l.length, w.length) < 4) return false
      return ratio(l, w) >= 0.85
    }
    let ks = [...(this.sess.get(iso) ?? [])].filter(([, [, l]]) => close(l)).map(([k]) => k)
    if (ks.length > 1 && party) {
      const wp = this.wpOf(iso)
      const fit = ks.filter(k => {
        const c = this.partyIn(k, wp)
        return c.size && c.top() === party
      })
      if (fit.length) ks = fit
    }
    return ks.length === 1 ? ks[0] : null
  }

  private bylast = new Map<Pool, Map<string, string[]>>()
  private near = new Map<string, Pool>()

  /** the people of a pool by folded surname; pools are fixed once the constructor has run */
  private surnames(pl: Pool): Map<string, string[]> {
    let m = this.bylast.get(pl)
    if (!m) {
      this.bylast.set(pl, (m = new Map()))
      for (const [k, [, l]] of pl) getOr(m, fold(l), () => []).push(k)
    }
    return m
  }

  private nearPool(w: string): Pool {
    let near = this.near.get(w)
    if (near) return near
    const i = WP_ORDER.indexOf(w)
    if (i < 0) throw new Error(`unknown Wahlperiode ${w}`)
    this.near.set(w, (near = new Map()))
    for (const j of [i - 1, i + 1]) {
      if (j >= 0 && j < WP_ORDER.length) for (const [k, v] of this.wp.get(WP_ORDER[j]) ?? []) near.set(k, v)
    }
    return near
  }

  private pools(iso: string): Pool[] {
    const w = this.wpOf(iso)
    return [this.sess.get(iso) ?? new Map(), this.wp.get(w) ?? new Map(), this.nearPool(w)]
  }

  private static firstOk(tok: string, first: Set<string>): boolean {
    if (tok.endsWith('.')) {
      const ini = new Set([...first].map(p => p[0]))
      return tok
        .replaceAll('-', '')
        .split('.')
        .filter(Boolean)
        .every(c => ini.has(c))
    }
    return tok.split('-').every(p => first.has(p) || first.has((NICK.get(p) ?? [p])[0]))
  }

  parse(text: string): [toks: string[], dr: boolean, rest: string] {
    const toks: string[] = []
    let pos = 0
    let dr = false
    while (toks.length < 5) {
      const m = match(TOK, text, pos)
      if (!m) break
      const tok = m[1]
      if (STOP.has(tok) || (isUpper(tok) && tok.length > 1)) break
      if (tok === 'Dr.') dr = true
      else toks.push(tok)
      pos = m.index + m[0].length
      if (tok === ',' && toks.length > 1) {
        const m2 = match(TOK, text, pos)
        const g = m2?.[1]
        if (
          m2 &&
          g &&
          g !== ',' &&
          g !== 'Dr.' &&
          !STOP.has(g) &&
          !(isUpper(g) && g.length > 1) &&
          !match(PARTYWORD, g)
        ) {
          toks.push(g)
          pos = m2.index + m2[0].length
        } else {
          toks.pop()
          pos = m.index
        }
        break
      }
    }
    return [toks, dr, text.slice(pos)]
  }

  resolve(
    iso: string,
    title: string,
    text: string,
    party: string | null = null,
    learn = false,
  ): [string | null, string] {
    const [toks, dr, rest] = this.parse(text)
    const words = toks.filter(t => t !== ',')
    this.status = 'none'
    if (!words.length) return [null, rest]
    let found: [cands: string[], given: string[], pool: Pool] | undefined
    let fallback: [string[], string[], Pool] | undefined
    for (const pl of this.pools(iso)) {
      const bylast = this.surnames(pl)
      const hits: [string[], string[]][] = []
      words.slice(0, 4).forEach((w, i) => {
        const double = i + 1 < words.length ? bylast.get(fold(`${w}-${words[i + 1]}`)) : undefined
        if (double) {
          hits.push([double, words.slice(0, i)])
          return
        }
        const ks = bylast.get(fold(w))
        if (ks) {
          let g = words.slice(0, i)
          if (toks.includes(',') && toks.indexOf(',') === i + 1 && toks.length > i + 2) g = [...g, toks[i + 2]]
          hits.push([ks, g])
        }
      })
      const fit = hits.filter(
        ([ks, g]) => g.length && ks.some(k => g.every(x => Resolver.firstOk(x, (pl.get(k) as Seat)[0]))),
      )
      if (fit.length) {
        const [ks, g] = fit[fit.length - 1]
        found = [ks, g, pl]
        break
      }
      if (fallback === undefined) {
        if (hits.length) fallback = [hits[0][0], hits[0][1], pl]
        else {
          for (const [i, w] of words.slice(0, 3).entries()) {
            const close = closeMatch(fold(w), bylast.keys(), 0.86)
            if (close !== undefined && w.length >= 5) {
              fallback = [bylast.get(close) as string[], words.slice(0, i), pl]
              break
            }
          }
        }
      }
    }
    found ??= fallback
    if (!found || !found[0].length) {
      this.stats.add('unknown')
      this.status = 'unknown'
      return [null, rest]
    }
    const [cands, given, pool] = found
    const g = GENDER.get(title)
    const wp = this.wpOf(iso)
    const filters: ((k: string) => boolean)[] = [
      k => (given.length ? given.every(x => Resolver.firstOk(x, (pool.get(k) as Seat)[0])) : true),
      k => !dr || (pool.get(k) as Seat)[2],
      k => {
        const c = this.genderOf(k)
        return g === undefined || !c.size || c.top() === g
      },
      k => {
        const c = this.partyIn(k, wp)
        return party === null || !c.size || c.top() === party
      },
    ]
    let c = [...cands]
    for (const f of filters) {
      if (c.length <= 1) break
      const n = c.filter(f)
      if (n.length) c = n
    }
    if (c.length !== 1) {
      this.stats.add('ambiguous')
      this.status = 'ambiguous'
      return [null, rest]
    }
    const k = c[0]
    if (learn && cands.filter(filters[0]).length === 1) {
      if (g) this.genderOf(k).add(g)
      if (party) this.observeParty(k, iso, party)
    }
    this.stats.add('resolved')
    this.status = 'resolved'
    return [k, rest]
  }
}
