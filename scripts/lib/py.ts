/** The few Python semantics the pipeline relies on, so its results don't depend on which language runs it:
 * Unicode-aware regular expressions, whitespace handling, Counter ordering, difflib similarity and the
 * layout of Python's json.dump (the committed work/*.json files keep their formatting). */

// Python's \w, \s and \d are Unicode-aware; JavaScript's are ASCII-only (\w) or slightly different (\s).
const WORD = String.raw`\p{L}\p{N}_`
const SPACE = String.raw`\t-\r\x1c-\x20\x85\xa0  -     　`
const DIGIT = String.raw`\p{Nd}`
const CLASSES: Record<string, string> = { w: WORD, s: SPACE, d: DIGIT }
const BOUNDARY = `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`

/** compiles a regular expression written in Python syntax, with Python's meaning of \w, \W, \s, \S, \d, \b */
export function re(source: string, flags = ''): RegExp {
  let out = ''
  let inClass = false
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]
    if (ch === '\\') {
      const n = source[++i]
      const lower = n.toLowerCase()
      if (lower in CLASSES && n !== lower) {
        if (inClass) throw new Error(`\\${n} inside a character class is not supported: ${source}`)
        out += `[^${CLASSES[lower]}]`
      } else if (n in CLASSES) out += inClass ? CLASSES[n] : `[${CLASSES[n]}]`
      else if (n === 'b' && !inClass) out += BOUNDARY
      else out += `\\${n}`
      continue
    }
    if (inClass) {
      if (ch === ']') inClass = false
    } else if (ch === '[') {
      inClass = true
      if (source[i + 1] === '^') {
        out += '[^'
        i++
        continue
      }
    }
    out += ch
  }
  return new RegExp(out, `${flags}u`)
}

const derived = new Map<RegExp, Map<string, RegExp>>()
function withFlag(r: RegExp, flag: 'g' | 'y'): RegExp {
  let m = derived.get(r)
  if (!m) derived.set(r, (m = new Map()))
  let d = m.get(flag)
  if (!d) m.set(flag, (d = new RegExp(r.source, r.flags.replace(/[gy]/g, '') + flag)))
  return d
}

/** re.match: a match starting exactly at pos */
export function match(r: RegExp, s: string, pos = 0): RegExpExecArray | null {
  const y = withFlag(r, 'y')
  y.lastIndex = pos
  return y.exec(s)
}

/** re.search */
export function search(r: RegExp, s: string): RegExpExecArray | null {
  if (r.global || r.sticky) throw new Error(`search needs a pattern without g/y: ${r}`)
  return r.exec(s)
}

/** re.finditer */
export function finditer(r: RegExp, s: string): RegExpExecArray[] {
  return [...s.matchAll(withFlag(r, 'g'))]
}

/** len(re.findall(...)) */
export function count(r: RegExp, s: string): number {
  let n = 0
  for (const _ of s.matchAll(withFlag(r, 'g'))) n++
  return n
}

/** re.sub with a literal replacement */
export function sub(r: RegExp, repl: string, s: string): string {
  return s.replace(withFlag(r, 'g'), () => repl)
}

/** re.fullmatch */
export function fullmatch(r: RegExp, s: string): boolean {
  const m = match(r, s)
  if (m && m[0].length === s.length) return true
  // the first match isn't necessarily the longest: anchor the pattern to be sure
  return new RegExp(`^(?:${r.source})$`, r.flags.replace(/[gy]/g, '')).test(s)
}

const STRIP = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, 'gu')
const SPLIT = new RegExp(`[${SPACE}]+`, 'u')

/** str.strip() */
export const strip = (s: string): string => s.replace(STRIP, '')

/** str.split() without arguments */
export const split = (s: string): string[] => strip(s).split(SPLIT).filter(Boolean)

/** str.isupper(): at least one cased character, and no lower-case one */
export const isUpper = (s: string): boolean => s !== s.toLowerCase() && s === s.toUpperCase()

/** bisect.bisect_right */
export function bisectRight(a: readonly number[], x: number): number {
  let lo = 0
  let hi = a.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (x < a[mid]) hi = mid
    else lo = mid + 1
  }
  return lo
}

/** the first element with the largest key, as Python's max(…, key=…) */
export function maxBy<T>(items: Iterable<T>, key: (x: T) => number): T {
  let best: T | undefined
  let bestKey = -Infinity
  let any = false
  for (const x of items) {
    const k = key(x)
    if (!any || k > bestKey) {
      best = x
      bestKey = k
      any = true
    }
  }
  if (!any) throw new Error('maxBy of an empty sequence')
  return best as T
}

/** the first element with the smallest key, as Python's min(…, key=…) */
export const minBy = <T>(items: Iterable<T>, key: (x: T) => number): T => maxBy(items, x => -key(x))

/** collections.Counter: insertion-ordered counts; mostCommon keeps insertion order among equal counts */
export class Counter<K> extends Map<K, number> {
  add(k: K, n = 1): void {
    this.set(k, (this.get(k) ?? 0) + n)
  }
  count(k: K): number {
    return this.get(k) ?? 0
  }
  update(other: Iterable<[K, number]>): void {
    for (const [k, n] of other) this.add(k, n)
  }
  mostCommon(n?: number): [K, number][] {
    const items = [...this].sort((a, b) => b[1] - a[1])
    return n === undefined ? items : items.slice(0, n)
  }
  /** most_common(1)[0][0] */
  top(): K {
    return this.mostCommon(1)[0][0]
  }
}

/** dict.setdefault / defaultdict access */
export function getOr<K, V>(m: Map<K, V>, k: K, make: () => V): V {
  let v = m.get(k)
  if (v === undefined) m.set(k, (v = make()))
  return v
}

// --- difflib -------------------------------------------------------------------------------------

/** difflib.SequenceMatcher(None, a, b).ratio() for strings */
export function ratio(a: string, b: string): number {
  const total = a.length + b.length
  return total ? (2 * matches(a, b)) / total : 1
}

function matches(a: string, b: string): number {
  const b2j = new Map<string, number[]>()
  for (let i = 0; i < b.length; i++) getOr(b2j, b[i], () => []).push(i)
  // autojunk: in sequences of 200+ elements, elements making up more than 1% are ignored
  if (b.length >= 200) {
    const ntest = Math.floor(b.length / 100) + 1
    for (const [elt, idxs] of b2j) if (idxs.length > ntest) b2j.delete(elt)
  }
  const longest = (alo: number, ahi: number, blo: number, bhi: number): [number, number, number] => {
    let besti = alo
    let bestj = blo
    let bestsize = 0
    let j2len = new Map<number, number>()
    for (let i = alo; i < ahi; i++) {
      const next = new Map<number, number>()
      for (const j of b2j.get(a[i]) ?? []) {
        if (j < blo) continue
        if (j >= bhi) break
        const k = (j2len.get(j - 1) ?? 0) + 1
        next.set(j, k)
        if (k > bestsize) {
          besti = i - k + 1
          bestj = j - k + 1
          bestsize = k
        }
      }
      j2len = next
    }
    while (besti > alo && bestj > blo && a[besti - 1] === b[bestj - 1]) {
      besti--
      bestj--
      bestsize++
    }
    while (besti + bestsize < ahi && bestj + bestsize < bhi && a[besti + bestsize] === b[bestj + bestsize]) bestsize++
    return [besti, bestj, bestsize]
  }
  let total = 0
  const queue: [number, number, number, number][] = [[0, a.length, 0, b.length]]
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop() as [number, number, number, number]
    const [i, j, k] = longest(alo, ahi, blo, bhi)
    if (!k) continue
    total += k
    if (alo < i && blo < j) queue.push([alo, i, blo, j])
    if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi])
  }
  return total
}

function quickRatio(a: string, b: string): number {
  const avail = new Counter<string>()
  for (const c of b) avail.add(c)
  let n = 0
  for (const c of a) {
    const left = avail.count(c)
    avail.set(c, left - 1)
    if (left > 0) n++
  }
  const total = a.length + b.length
  return total ? (2 * n) / total : 1
}

/** difflib.get_close_matches(word, possibilities, n=1, cutoff) */
export function closeMatch(word: string, possibilities: Iterable<string>, cutoff: number): string | undefined {
  let best: [number, string] | undefined
  for (const x of possibilities) {
    const total = x.length + word.length
    const realQuick = total ? (2 * Math.min(x.length, word.length)) / total : 1
    if (realQuick < cutoff || quickRatio(x, word) < cutoff) continue
    const score = ratio(x, word)
    if (score < cutoff) continue
    // heapq.nlargest on (score, x): among equal scores the larger string wins
    if (!best || score > best[0] || (score === best[0] && x > best[1])) best = [score, x]
  }
  return best?.[1]
}

// --- json ----------------------------------------------------------------------------------------

/** json.dumps(v, ensure_ascii=False) with Python's default separators; Maps keep their key order */
export function dumps(v: unknown): string {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v)
  if (Array.isArray(v)) return `[${v.map(dumps).join(', ')}]`
  const entries = v instanceof Map ? [...v] : Object.entries(v)
  return `{${entries.map(([k, x]) => `${JSON.stringify(String(k))}: ${dumps(x)}`).join(', ')}}`
}
