import { finditer, re, search } from './lib/py.ts'

/** What an agenda item is in the minutes: from its heading up to the next item. */
export type Section = { start: number; end: number; joint: boolean }

// Titles in agenda and minutes differ in spaces, hyphens, punctuation and numbers, and the minutes put the item's
// number anywhere in its heading ("Zu Punkt Umbesetzung von Ausschüssen; 27.a hier: …"), so only letters are compared.
const LETTER = re(String.raw`[a-zäöüß]`)
export type Letters = { text: string; at: number[] }
export function letters(s: string): Letters {
  const at: number[] = []
  let text = ''
  for (let i = 0; i < s.length; i++) {
    const short =
      s.startsWith('MG', i) && !search(LETTER, (s[i - 1] ?? '').toLowerCase() + (s[i + 2] ?? '').toLowerCase())
    const add = short ? 'mönchengladbach' : s[i].toLowerCase()
    if (!short && (add.length !== 1 || !search(LETTER, add))) continue
    text += add
    for (let k = 0; k < add.length; k++) at.push(i)
    if (short) i++
  }
  return { text, at }
}

const HEADING = String.raw`Zu (?:Punkt|TOP|Tagesordnungspunkt)\b`
const ITEM_HEADING = re(HEADING)
const PROTOCOL = re(String.raw`Protokollierung\b`)
const VOTE = re(String.raw`Abstimmungsergeb(?!nissen)\w*`)
const NUMBERED = re(
  String.raw`(?:${HEADING}[\s:]*(?:\d[\d.]*\s?[a-z]?\)?[\s:]*)?|(?:^|\s)\d{1,3}(?:\.\d{1,2})*\.?\s?[a-z]?\)?\s+)$`,
)

/** Where the debate begins, after the table of contents. */
export function debateStart(t: string): number {
  const first = search(VOTE, t)?.index ?? t.length
  const headings = finditer(ITEM_HEADING, t)
  const protocol = finditer(PROTOCOL, t.slice(0, first)).at(-1)
  return Math.max(protocol?.index ?? 0, headings.length > 3 ? headings[0].index : 0)
}

const KEY = 24
/** Where the heading of an agenda item stands in the debate, or null if its title isn't there. */
export function findHeading(t: string, debate: Letters, from: number, title: string): number | null {
  const want = letters(title).text
  const key = want.slice(0, KEY)
  if (key.length < 8) return null
  let best: { at: number; score: number } | null = null
  for (let i = debate.text.indexOf(key); i >= 0; i = debate.text.indexOf(key, i + 1)) {
    let n = key.length
    while (n < want.length && debate.text[i + n] === want[n]) n++
    const at = from + debate.at[i]
    // the longest match wins, unless another one is marked as the heading of an item
    const before = search(NUMBERED, t.slice(Math.max(0, at - 40), at))?.[0]
    const score = n * 2 + (before ? (search(ITEM_HEADING, before) ? 2 * KEY : KEY) : 0)
    if (!best || score > best.score) best = { at, score }
  }
  return best && best.score >= Math.min(want.length, KEY) * 2 ? best.at : null
}

const HEADING_TEXT = 60
const ELSEWHERE = re(String.raw`\b[Ss]iehe (?:Protokollierung|Ausführungen|Beratung) `)
const MOST_JOINT = 6
/**
 * The section that starts at a heading, given the headings of all items. Items debated together have their headings in
 * a row ("Zu Punkt 5 … Zu Punkt 6 … Die Vorsitzende bittet …"): the text after the last one belongs to all of them.
 */
export function section(t: string, start: number, title: string, headings: readonly number[]): Section | null {
  const ends = [...headings, ...finditer(ITEM_HEADING, t).map(m => m.index)]
    .filter(h => h > start + title.length / 2)
    .sort((a, b) => a - b)
  // "Siehe Protokollierung zu TOP 18": the item was dealt with elsewhere
  if (ends.length && search(ELSEWHERE, t.slice(start + title.length / 2, ends[0])))
    return { start, end: ends[0], joint: false }
  let i = 0
  let from = start
  let length = title.length + HEADING_TEXT
  while (i < ends.length && ends[i] - from < length && !search(VOTE, t.slice(start, ends[i]))) {
    // a heading's own title and the "Zu Punkt" before it are one heading
    from = ends[i]
    length = title.length + HEADING_TEXT
    i++
  }
  // that many headings in a row are the table of contents, unless they are marked as headings
  if (i > MOST_JOINT && !search(ITEM_HEADING, t.slice(Math.max(0, start - 40), start))) return null
  return { start, end: ends[i] ?? t.length, joint: i > 0 }
}

// "Ja-Stimmen: 15 Nein-Stimmen: 8" and "Ja 15 Nein 8", or "40 Ja, 35 Nein": whichever comes first is how it's written
const LABEL_FIRST = re(String.raw`\b(ja|nein)(?:-?\s?stimmen)?\s*:?\s*(\d+)`)
const COUNT_FIRST = re(String.raw`(\d+)\s*(ja|nein)\b`)
function ballots(s: string): { yes: number; no: number } | null {
  const label = finditer(LABEL_FIRST, s).map(m => ({ at: m.index, what: m[1], n: Number(m[2]) }))
  const count = finditer(COUNT_FIRST, s).map(m => ({ at: m.index, what: m[2], n: Number(m[1]) }))
  const all = (label[0]?.at ?? Infinity) <= (count[0]?.at ?? Infinity) ? label : count
  const of = (what: string) => all.find(b => b.what === what)?.n
  const yes = of('ja')
  const no = of('nein') ?? 0
  return yes === undefined || yes + no === 0 ? null : { yes, no }
}

const RULES: [RegExp, string][] = [
  [re('zurückgezogen|ohne abstimmung'), 'Sonstiges'],
  [re('kenntnis'), 'Kenntnisnahme'],
  [re('verwiesen|verweisung|vertagt|verschoben|geschoben|zurückgestellt'), 'Vertagt'],
  // "abgelehn" is a typo in the minutes of 17.06.2009
  [re('abgelehn|nicht beschlossen|nicht empfohlen'), 'Abgelehnt'],
  [re('^[^.]{0,60}einstimmig'), 'Einstimmig'],
  [re(String.raw`mehrheit|gegen \d+ (?:nein-)?stimmen|\d+ gegenstimmen`), 'Mehrheitlich'],
]
const ADOPTED = re('beschlossen|angenommen|zugestimmt')
const BY_VOTE = re(String.raw`einstimmig|mehrheit|stimmen\b`)
/** `voted`: the minutes record a vote, not just that the item was noted, withdrawn or moved. */
export type Result = { result: string; voted: boolean }
/**
 * The result a recorded vote states, or null where it only says that something was adopted "with changes" or
 * contradicts its own count ("Beschlossen (Ja 8 Nein 10)").
 */
export function voteResult(after: string): Result | null {
  const s = after.toLowerCase()
  const b = ballots(s)
  const counted = !b ? null : b.yes <= b.no ? 'Abgelehnt' : b.no === 0 ? 'Einstimmig' : 'Mehrheitlich'
  const said = RULES.find(([r]) => search(r, s))?.[1]
  if (counted === 'Abgelehnt' && !search(re('abgelehn|nicht'), s) && (said ? said !== 'Abgelehnt' : search(ADOPTED, s)))
    return null
  const result = said ?? counted
  if (!result) return null
  const voted =
    result === 'Vertagt' ? !!b || !!search(BY_VOTE, s) : result !== 'Sonstiges' && result !== 'Kenntnisnahme'
  return { result, voted }
}

const OF = String.raw`(?:\w*[Aa]ntrag(?:e?s)?|Beschlussentwurf|Beschlussvorschlag|Beschluss)\s+(?:der|des|von)\s+([^.;:]{3,90})`
const ABOUT = re(OF)
// a vote on the motion of certain Fraktionen: "lässt über den Antrag der … abstimmen", "Abstimmungsergebnis zum
// Antrag der …:"
const CALLED = re(
  String.raw`\büber\s+(?:den|diesen)\s+(?:\w+\s+)?${OF.replace('[^.;:]{3,90}', '[^.;:]{3,90}?')}\s+abstimmen`,
)
// "Abstimmungsergebnis zum Fraktionsantrag: …" names what the vote was on after the word, the rest before it
const NAMED = re(String.raw`^\s*(?:zum|zur|zu dem|über|des|für)\b`)
// votes on how to go on with an item, not on the Antrag
const PROCEDURE = re(
  String.raw`Geschäftsordnung|GO-Antrag|Antrag auf (?:getrennte|geheime|namentliche|Verschiebung|Vertagung|Verweisung)|(?:Schluss|Ende) der (?:Debatte|Rede|Aussprache|Beratung)|zu (?:vertagen|verweisen|verschieben|schieben)\b`,
)
const PUTTING_OFF = String.raw`(?:Vertagung|Verweisung|Verschiebung)`
const PUT_OFF = re(
  String.raw`${PUTTING_OFF}santrag|stimmt der ${PUTTING_OFF}[^.]*\szu\b|(?:über|zur) (?:die )?${PUTTING_OFF}\b|\ban (?:den|die) [\w-]+ weiterzuleiten`,
)
// "Abstimmungsergebnis: Zu den Punkten 1 und 2: … Zum Punkt 3: …"
const SEPARATE = re('[Gg]etrennte Abstimmung')
const PARTS = re(String.raw`(?:\bzu[mr]?\s+(?:den\s+)?(?:Nr\.\s*)?|\b(?:Punkt\w*|Ziffer\w*)\s*)\d`, 'i')
// the result ends where a new sentence starts after its verb or noun
const RESULT_END = re(
  String.raw`\b(?:beschlossen|abgelehnt|angenommen|zurückgezogen|verwiesen|verschoben|geschoben|vertagt|Kenntnisnahme|Beschluss|Abstimmung)\.?\s+(?=(?!Ja\b|Ja-|Nein|Enthalt|Gegen)[A-ZÄÖÜ])`,
)
const VOTE_END = re(
  String.raw`${HEADING}|Seite \d+ von|\s\d{1,3}\.\s[A-ZÄÖÜ]|\s(?:Der|Die|RH|RF|Ratsherr|Ratsfrau|Herr|Frau)\s`,
)
function resultText(rest: string): string {
  const named = search(NAMED, rest) ? rest.indexOf(':') + 1 : 0
  const text = rest.slice(named)
  const end = search(RESULT_END, text)
  return end ? text.slice(0, end.index + end[0].length) : text
}

const sameResult = (rs: (Result | null)[]): Result | null => (rs.every(r => r?.result === rs[0]?.result) ? rs[0] : null)

type Vote = {
  result: Result | null
  /** what it is on: the Antrag, how to go on, or putting the item off */
  kind: 'antrag' | 'procedure' | 'putOff'
  /** the Fraktionen whose motion was called for the vote */
  called: string[]
  /** the Fraktionen of the motion last mentioned before the vote */
  mentioned: string[]
  /** voted on point by point */
  parts: boolean
}
function readVotes(text: string, parties: (s: string) => string[]): Vote[] {
  const marks = finditer(VOTE, text)
  return marks.map((m, i) => {
    const from = m.index + m[0].length
    const next = marks[i + 1]?.index ?? text.length
    const rest = text.slice(from, Math.min(next, from + 160))
    const label = search(NAMED, rest) ? rest.slice(0, rest.indexOf(':') + 1) : ''
    const stop = label ? null : search(VOTE_END, rest)
    const before = text.slice(Math.max(i ? marks[i - 1].index + 40 : 0, m.index - 700), m.index)
    const on = label || before.slice(-250)
    const own = search(ABOUT, label)?.[1]
    const long = text.slice(from, Math.min(next, from + 300))
    const points = finditer(PARTS, long)
    const separate = points.length > 0 && (points[0].index < 40 || search(SEPARATE, long.slice(0, 40)))
    const byPoint = separate
      ? points.map((p, k) => voteResult(resultText(long.slice(p.index + p[0].length, points[k + 1]?.index))))
      : []
    return {
      result: byPoint.length > 1 ? sameResult(byPoint) : voteResult(resultText(rest.slice(0, stop?.index))),
      kind: search(PUT_OFF, on) ? 'putOff' : search(PROCEDURE, on) ? 'procedure' : 'antrag',
      called: parties(own ?? finditer(CALLED, before.slice(-350)).at(-1)?.[1] ?? ''),
      mentioned: parties(own ?? finditer(ABOUT, before).at(-1)?.[1] ?? ''),
      parts: byPoint.length > 1,
    }
  })
}

/**
 * The result the minutes record for an Antrag of the Fraktionen `by` in its section, or null if they don't settle it:
 * no vote, votes with different results or on single points, or a vote on a text of other Fraktionen.
 */
export function minutesResult(
  t: string,
  s: Section,
  by: readonly string[],
  parties: (s: string) => string[],
): Result | null {
  const all = readVotes(t.slice(s.start, s.end), parties)
  const last = all.at(-1)
  if (last?.kind === 'putOff' && last.result?.voted && last.result.result !== 'Abgelehnt')
    return { result: 'Vertagt', voted: true }
  const votes = all.filter(v => v.kind === 'antrag' || v.parts)
  const mine = votes.filter(v => v.called.length === by.length && v.called.every(p => by.includes(p)))
  const others = (v: Vote) => v.called.length > 0 && !v.called.some(p => by.includes(p))
  const counted = mine.length ? mine : votes.some(v => !others(v)) ? votes.filter(v => !others(v)) : votes
  const names = (v: Vote) => v.mentioned.some(p => by.includes(p))
  if (counted.some(v => v.mentioned.length > 0 && !names(v))) return null
  // a vote after several headings may be on any of these items
  if (s.joint && !counted.every(names)) return null
  const results = new Set(counted.map(v => v.result?.result))
  return results.size === 1 ? (counted[0].result ?? null) : null
}

const PERSONNEL = re(String.raw`(?:besetzung|Bestimmung|Bestellung|Benennung|Entsendung|Wahl)`)
const SPEAKERS = re(String.raw`Diskussionsteilnehm|Wortmeldung|Es sprechen|beteiligen sich`)
const CALLS_VOTE = re(String.raw`^\s*(?:\S+\s+){0,4}?(?:lässt|läßt|lassen)\b[^.]{0,120}abstimmen`)
/**
 * Whether a person named at `pos` doesn't speak on the item: it appoints them ("neues Mitglied: RH A"), or they are in
 * the chair and only call the vote.
 */
export function notSpeaking(t: string, s: Section, pos: number): boolean {
  const appointed = search(PERSONNEL, t.slice(s.start, s.start + 160)) && !search(SPEAKERS, t.slice(s.start, pos))
  const chairs = search(re('[Vv]orsitzende'), t.slice(Math.max(0, pos - 30), pos))
  return !!appointed || (!!chairs && !!search(CALLS_VOTE, t.slice(pos, pos + 200)))
}
