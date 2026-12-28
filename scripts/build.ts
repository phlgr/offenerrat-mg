import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { type AgendaAntrag, agendaAntrag, trimTitle } from './antrag.ts'
import { type Decision, decision } from './decisions.ts'
import { partyOk, smoothSlips, wp, WP_ORDER } from './fraktion.ts'
import { GREMIEN, RAT } from './gremien.ts'
import { LEADERS } from './leaders.ts'
import {
  bisectRight,
  count,
  Counter,
  dumps,
  finditer,
  getOr,
  match,
  maxBy,
  minBy,
  re,
  search,
  split,
  sub,
} from './lib/py.ts'
import { debateStart, findHeading, letters, notSpeaking, minutesResult, type Section, section } from './minutes.ts'
import { fold, GENDER, type Gender, isSb, type Person, person, Resolver, roster, spelling, TITLE } from './names.ts'
import { type AgendaItem, minutesId, type Session } from './parse.ts'
import { type Ref, speaking } from './speaking.ts'

const S = process.argv[2]
// for the automatic import, which has no archive of texts: read only the minutes whose text is there and keep the
// rows of records.json for all others. Without it every text is read, which a changed rule needs
const ONLY_NEW = process.argv[3] === '--new'
if (!S) {
  console.error('usage: bun scripts/build.ts <work dir> [--new]')
  process.exit(2)
}

const read = (f: string): string => readFileSync(f, 'utf8').replace(/\r\n?/g, '\n')

type Sess = Session & { iso: string; g: number; sid: string; txt: string }

const sess: Sess[] = []
for (const g of GREMIEN.keys()) {
  if (!existsSync(`${S}/${g}/sessions.json`)) continue
  for (const x of JSON.parse(read(`${S}/${g}/sessions.json`)) as Session[]) {
    const [d, m, y] = x.date.split('.')
    const iso = `${y}-${m}-${d}`
    sess.push({ ...x, iso, g, sid: `${iso}#${g}_${x.ksinr}`, txt: `${S}/${g}/txt/${iso}_${x.ksinr}.txt` })
  }
}
sess.sort((a, b) => (a.sid < b.sid ? 1 : a.sid > b.sid ? -1 : 0))

const N1 = re(String.raw`-\n\s*(?=[a-zäöüß])`)
const N2 = re(String.raw`(?<=[a-zäöüß])-\n\s*(?=[A-ZÄÖÜ][a-zäöüß])`)
const N3 = re(String.raw`\n\s*(Seite )?\d+\s*\n`)
const N4 = re(String.raw`\s+`)
function norm(t: string): string {
  t = sub(N1, '', t)
  t = sub(N2, '-', t)
  t = sub(N3, '\n', t)
  return sub(N4, ' ', t)
}

const PR: [string, RegExp][] = (
  [
    ['CDU', String.raw`\bCDU\b`],
    ['SPD', String.raw`\bSPD\b`],
    ['Grüne', 'GR[ÜU]NE|Grüne|Grünen|B[ÜU]NDNIS 90|Bündnis 90'],
    ['FDP', String.raw`\bFDP\b`],
    ['Linke', 'LINKE|Linke|LiNKE'],
    ['AfD', String.raw`\bAfD\b`],
    ['FWG', String.raw`\bFWG\b`],
    ['Piraten', 'Piraten|PiPa'],
    ['Volt', String.raw`VOLT|Volt\b`],
    ['Andere', String.raw`B[ÜU]NDNIS DEUTSCHLAND|Bündnis Deutschland|\bALFA\b|\bLKR\b|\bLi[Ll][Oo]\b|[Ff]raktionslos`],
  ] as const
).map(([p, r]) => [p, re(r)])
function parties(s: string): string[] {
  const ps = PR.filter(([, r]) => search(r, s)).map(([p]) => p)
  if (ps.includes('Andere') && ps.length > 1) ps.splice(ps.indexOf('Andere'), 1)
  if (ps.includes('FDP') && ps.includes('Volt') && ps.length === 2) return ['FDP']
  return ps
}

const TOP = new Map(
  (
    [
      [
        'Haushalt & Finanzen',
        'außerplanmäßig|überplanmäßig|sparkasse|dringlichkeitsentscheidung|haushalt|finanz|steuer|gebühr|jahresabschluss|jahresrechnung|kredit|konsolid|sondervermögen',
      ],
      [
        'Stadtentwicklung & Bauen',
        'stadtteil|wohnumfeld|masterplan|denkmal|verwaltungsgebäude|rathaus|bebauungsplan|flächennutzungsplan|stadtentwicklung|städtebau|quartier|innenstadt|sanierungsgebiet|wohnungsbau|wohnraum|bauvorhaben',
      ],
      [
        'Verkehr & Mobilität',
        String.raw`verkehr|radweg|fahrrad|öpnv|\bbus|parken|parkplatz|mobilität|bahnhof|straßenbau`,
      ],
      [
        'Umwelt, Klima & Energie',
        String.raw`abfall|müll|entsorgung|abwasser|friedhof|klima|umwelt|\bbäume|baumschutz|natur|co2|emission|solar|photovoltaik|energie`,
      ],
      ['Schule & Bildung', 'schule|bildung|ganztag|gymnas|grundschul|schulbau'],
      ['Kinder, Jugend & Familie', String.raw`\bkita|kindertages|jugend|kinder|familie`],
      [
        'Soziales & Gesundheit',
        'corona|pandemie|covid|begegnung|betreuung|ehrenamt|sozial|gesundheit|senior|armut|pflege|obdach|inklusion|gleichstell',
      ],
      ['Migration & Integration', 'flücht|asyl|integration|migra|geflüchtet'],
      [
        'Sicherheit & Ordnung',
        'ordnungsdienst|sicherheit|polizei|feuerwehr|kriminal|rettungsdienst|katastrophenschutz',
      ],
      [
        'Wirtschaft & Digitales',
        'touris|verkaufsstellen|marketing|mgmg|ratsinformation|desksharing|wirtschaft|digital|gewerbe|ewmg|wfmg|breitband|einzelhandel|arbeitsplätze',
      ],
      ['Kultur & Sport', String.raw`kultur|theater|museum|\bsport|bäder|musik|stadion|borussia|bibliothek`],
      [
        'Stadtwerke & Beteiligungen',
        String.raw`nvv|\bngn|stadtwerke|\bmags\b|gesellschaftsvertrag|aufsichtsrat|\bgmbh`,
      ],
      [
        'Rat, Gremien & Personal',
        String.raw`satzung für die|richtlinien für die fraktionen|städtetag|schiedsperson|zusatzname|anregung an den rat|niederschrift|ehrenbürger|umbesetzung|benennung|beigeordnete[nr]? |sachkundige|wahl der|wahl des|neuwahl|hare|entsendung|vertreter\*?innen in`,
      ],
    ] as const
  ).map(([k, r]) => [k as string, re(r)]),
)
const TOPK = [...TOP.keys()]
const BOIL = re(
  String.raw`ausschuss für finanzen[\w ,\-]*|berichterstattung:[^.]{0,60}|stadtdirektor und -?kämmerer|ausschuss für [a-zäöüß ,\-]{0,90}?(?=empf|hat|beschl|\.|$)|hauptausschuss|haushaltsmittel|haushaltsrechtlich|finanzielle auswirkung\w*|finanzierung ist|im haushalt`,
  'i',
)

const BODY_CHARS = 2500
const TITLE_HITS = 1
const BODY_HITS = 3

function topic(title: string, body: string, prefer: readonly string[] = []): string {
  const tl = sub(BOIL, ' ', title.toLowerCase())
  const bl = sub(BOIL, ' ', body.toLowerCase()).slice(0, BODY_CHARS)
  for (const [text, need] of [
    [tl, TITLE_HITS],
    [bl, BODY_HITS],
  ] as const) {
    const sc = new Map(TOPK.map(k => [k, count(TOP.get(k) as RegExp, text)]))
    const v = Math.max(...sc.values())
    if (v >= need) {
      const top = TOPK.filter(k => sc.get(k) === v)
      return top.find(k => prefer.includes(k)) ?? top[0]
    }
  }
  return 'Sonstiges'
}

// The Planungsausschuss also dealt with traffic until the Ausschuss für Umwelt und Mobilität (2020), the
// Sozialausschuss with refugees until the Ausschuss für Chancengerechtigkeit und Integration (2025).
const U = 'Umwelt, Klima & Energie'
const V = 'Verkehr & Mobilität'
const SI = 'Sicherheit & Ordnung'
const K = 'Kultur & Sport'
const B = 'Stadtentwicklung & Bauen'
const SO = 'Soziales & Gesundheit'
const MI = 'Migration & Integration'
const SUBJECTS_BY_KGRNR = new Map<number, string[]>([
  [82, [B, V]],
  [229, [U, V]],
  [88, [U, SI]],
  [227, [SI]],
  [85, ['Schule & Bildung']],
  [78, ['Kinder, Jugend & Familie']],
  [68, [SO, MI]],
  [269, [MI]],
  [80, [K]],
  [75, [K]],
])
const FACHNAME: [pattern: string, subjects: string[]][] = [
  ['ausschuss für umwelt und mobilität', [U, V]],
  ['umwelt- und feuerwehrausschuss', [U, SI]],
  ['umweltausschuss|ausschuss für umwelt', [U]],
  ['verkehrsausschuss|ausschuss für verkehr|mobilitätsausschuss', [V]],
  ['ausschuss für feuerwehr|feuerwehrausschuss|ordnungsausschuss', [SI]],
  [
    'planungs- und bauausschuss|ausschuss für planung|bauausschuss|planungsausschuss|ausschuss für stadtentwicklung',
    [B, V],
  ],
  ['schul- und bildungsausschuss|ausschuss für schule|schulausschuss|bildungsausschuss', ['Schule & Bildung']],
  ['jugendhilfeausschuss', ['Kinder, Jugend & Familie']],
  ['ausschuss für soziales|sozialausschuss|sozial- und gesundheitsausschuss|gesundheitsausschuss', [SO, MI]],
  [String.raw`ausschuss für chancen\w* und integration|integrationsausschuss|integrationsrat`, [MI]],
  ['kulturausschuss|ausschuss für kultur', [K]],
  [
    'sport- und bäderausschuss|sport und bäderausschuss|sportausschuss|bäderausschuss|ausschuss für freizeit,? sport',
    [K],
  ],
]
const FACHRX = re(FACHNAME.map(([p]) => `(${p})`).join('|'))
const RECOMMEND = re('empfiehlt|empfehlen|empfeh- len', 'i')
const SPACE_END = re(String.raw`\s$`)
const RECOMMEND_CHARS = 400

const matchedAlternative = (m: RegExpExecArray): number => m.findIndex((x, i) => i > 0 && x !== undefined) - 1

function recommendingSubjects(body: string): string[] | null {
  let prev = 0
  for (const m of finditer(RECOMMEND, body)) {
    // up to 400 characters of the same sentence before the verb. Walking back from the verb is linear; one pattern
    // for both, `([^.:;!?]{0,400}?)\s?(?:empfiehlt|…)`, retries those 400 characters from every position
    const end = m.index - (m.index > prev && search(SPACE_END, body.slice(m.index - 1, m.index)) ? 1 : 0)
    let from = end
    while (from > prev && end - from < RECOMMEND_CHARS && !'.:;!?'.includes(body[from - 1])) from--
    prev = m.index + m[0].length
    const f = search(FACHRX, body.slice(from, end).toLowerCase())
    if (f) return FACHNAME[matchedAlternative(f)][1]
  }
  return null
}

function best(subj: readonly string[], title: string, body: string): string {
  const t = sub(BOIL, ' ', `${title} ${body.slice(0, BODY_CHARS)}`.toLowerCase())
  return maxBy(subj, k => count(TOP.get(k) as RegExp, t))
}

function itemTopic(g: number, title: string, body: string): string {
  const fach = SUBJECTS_BY_KGRNR.get(g)
  if (fach) {
    const tp = topic(title, body, fach)
    return tp === 'Sonstiges' ? best(fach, title, body) : tp
  }
  const subj = recommendingSubjects(body)
  const tp = topic(title, body, subj ?? [])
  if (!subj || tp === 'Rat, Gremien & Personal' || subj.includes(tp)) return tp
  return best(subj, title, body)
}

const RAW = new Map(sess.filter(x => existsSync(x.txt)).map(x => [x.sid, read(x.txt)]))
const GOF = new Map(sess.map(x => [x.sid, x.g]))

type Published = {
  sessions: SessionRecord[]
  speech: Speech[]
  motions: Motion[]
  votes: Vote[]
  disrupt: Disrupt[]
  gender: Record<string, Gender | null>
  role: Record<string, 'rat' | 'sb'>
  silent: [name: string, party: string, wp: string][]
}
const OLD = ONLY_NEW ? (JSON.parse(read(`${S}/records.json`)) as Published) : null
/** published minutes without a text here, by session: they keep their rows */
const KEPT = new Map(OLD?.sessions.filter(s => s.prot && GOF.has(s.id) && !RAW.has(s.id)).map(s => [s.id, s]))
const rowsOf = <T extends readonly [string, ...unknown[]]>(rows: readonly T[] = []): Map<string, T[]> =>
  Map.groupBy(rows, row => row[0])
const OLD_SPEECH = rowsOf(OLD?.speech)
const OLD_MOTIONS = rowsOf(OLD?.motions)
const OLD_VOTES = rowsOf(OLD?.votes)
const OLD_DISRUPT = rowsOf(OLD?.disrupt)
// the people in the published rows stand in for the attendance lists of the kept minutes: [name, party] by session. Members who
// never spoke are added to the last Rat session of their Wahlperiode
const SEEN = new Map(
  [...KEPT.keys()].map(sid => [
    sid,
    [
      ...(OLD_SPEECH.get(sid) ?? []).map(([, n, p]) => [n, p]),
      ...(OLD_DISRUPT.get(sid) ?? []).map(([, , n, p]) => [n, p]),
    ].filter((x): x is [string, string] => !!x[0] && !!x[1]),
  ]),
)
for (const [n, p, w] of OLD?.silent ?? []) {
  const last = sess.find(x => x.g === RAT && wp(x.sid) === w && KEPT.has(x.sid))
  if (last) SEEN.get(last.sid)?.push([n, p])
}
const publishedPeople = (names: Iterable<string>, role: 'rat' | 'sb'): Person[] =>
  [...new Set(names)].filter(n => OLD?.role[n] === role).map(person)
function rosters(role: 'rat' | 'sb', fromText: (raw: string, g: number) => Person[]): Map<string, Person[]> {
  const out = new Map<string, Person[]>()
  for (const { sid, g } of sess) {
    if (role === 'sb' && g === RAT) continue
    const raw = RAW.get(sid)
    const seen = SEEN.get(sid)
    if (raw !== undefined) out.set(sid, fromText(raw, g))
    else if (seen) {
      out.set(
        sid,
        publishedPeople(
          seen.map(([n]) => n),
          role,
        ),
      )
    }
  }
  return out
}
/** the council's member list (kp0040.asp): members and mayors, no staff */
function councilMembers(): [first: string[], last: string, fraktion: string, role: string][] {
  const file = `${S}/${RAT}/members.json`
  if (!existsSync(file)) return []
  return (JSON.parse(read(file)) as [string, string, string][]).flatMap(([n, fr, role]) => {
    const ws = split(n).filter(w => w !== 'Dr.')
    const elected = role === 'Ratsmitglied' || role.endsWith('rgermeister') || role.endsWith('rgermeisterin')
    return ws.length >= 2 && elected ? [[ws.slice(0, -1), ws[ws.length - 1], fr, role]] : []
  })
}
const PUBLISHED_NAMES = Object.keys(OLD?.role ?? {})
const R = new Resolver(
  rosters('rat', (raw, g) => roster(raw, g === RAT ? undefined : 'council')),
  wp,
  publishedPeople(PUBLISHED_NAMES, 'rat'),
  OLD ? councilMembers().map(([first, last]) => [first, last, false]) : [],
)
const SAL = new Map<string, Gender>()
const RS = new Resolver(
  rosters('sb', raw => roster(raw, 'sb', SAL)),
  wp,
  publishedPeople(PUBLISHED_NAMES, 'sb'),
)
RS.gender = R.gender
RS.party = R.party
RS.dated = R.dated
RS.stats = R.stats
const SB_GENDER = new Map<string, Counter<Gender>>()
for (const [s, g] of SAL) {
  const c = RS.canon.get(s)
  if (c) getOr(SB_GENDER, Resolver.key(c), () => new Counter()).add(g)
}
const NAME = (k: string): string => R.display.get(k) ?? RS.display.get(k) ?? k

const CURRENT = new Map<string, string>()
const AFD = re(String.raw`\bafd\b`, 'i')
for (const g of GREMIEN.keys()) {
  if (!existsSync(`${S}/${g}/members.json`)) continue
  for (const [n, fr] of JSON.parse(read(`${S}/${g}/members.json`)) as [string, string, string][]) {
    const ws = split(n).filter(w => w !== 'Dr.')
    const ps = search(AFD, fr) ? ['AfD'] : parties(fr)
    if (ws.length >= 2 && ps.length === 1) CURRENT.set(spelling([ws[0]], fold(ws[ws.length - 1])), ps[0])
  }
}
function currentParty(k: string): string | null {
  const ws = split(NAME(k))
  return ws.length >= 2 ? (CURRENT.get(spelling([ws[0]], fold(ws[ws.length - 1]))) ?? null) : null
}

const PTXT = re(
  String.raw`\s*[\(,]\s*(?!(?:sB|SB|RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Herr|Frau|Bürgermeister|Oberbürgermeister|Stadt|Beigeordnete)\b)([^(),;:]{2,45})[),]`,
)
// "lässt RF A, über den Antrag der SPD-Fraktion, …, abstimmen": that Fraktion is not RF A's
const MOTION_OF = re(String.raw`\bAntr[aä]g`)
const SEATHEAD = re(
  String.raw`(?:Mitglied\w*|Stellvertret\w*|Stellv\.|Fraktion|\d+\.)\s*\(?\s*([A-ZÄÖÜ][\w/ .\-]{1,40}?)\s*\)?\s*:?\s+(?=(?:RH|RF|sB|SB|Ratsherr|Ratsfrau|Herr|Frau|[A-ZÄÖÜ]))`,
)
const OBS = new Map<string, Map<string, Counter<Gender>>>()
const GTITLE = new Map([...GENDER].filter(([t]) => !t.startsWith('Bgm')))

function genderOf(k: string): Gender | null {
  const obs = OBS.get(k) ?? new Map<string, Counter<Gender>>()
  for (const iso of [...obs.keys()].sort().reverse()) {
    const c = obs.get(iso) as Counter<Gender>
    if (c.count('f') !== c.count('m')) return c.count('f') > c.count('m') ? 'f' : 'm'
  }
  const c = SB_GENDER.get(k)
  if (c && c.count('f') !== c.count('m')) return c.count('f') > c.count('m') ? 'f' : 'm'
  return null
}

function refs(seg: string, iso: string, learn = false): Ref[] {
  const out: Ref[] = []
  const rat = GOF.get(iso) === RAT
  for (const mt of finditer(TITLE, seg)) {
    const title = mt[1]
    const end0 = mt.index + mt[0].length
    const sb = isSb(title)
    if (sb && rat && !learn) continue
    const text = seg.slice(end0, end0 + 120)
    const [toks, , rest] = R.parse(text)
    if (!toks.length || ['Herr', 'Frau', 'Oberbürgermeister'].includes(toks[0])) continue
    let stated: string | null = null
    const pm = match(PTXT, rest)
    const consumed = text.slice(0, text.length - rest.length)
    const cand = pm ? [pm[1]] : []
    if (consumed.includes(',')) cand.push(consumed.slice(consumed.indexOf(',') + 1))
    for (const c of cand) {
      if (search(MOTION_OF, c)) continue
      const ps = parties(c)
      if (ps.length === 1) {
        stated = ps[0]
        break
      }
    }
    if (sb && rat && stated === null) {
      const hs = finditer(SEATHEAD, seg.slice(Math.max(0, mt.index - 160), end0))
      const ps = hs.length ? parties(hs[hs.length - 1][1]) : []
      if (ps.length === 1) stated = ps[0]
    }
    let k: string | null = null
    for (const P of sb && rat ? [RS] : sb ? [RS, R] : [R]) {
      ;[k] = P.resolve(iso, title, text, stated, learn)
      if (k === null && P.status === 'unknown' && stated && toks.filter(t => t !== ',').length === 1) {
        k = P.uniqueSurname(toks[0]) ?? P.nearSurname(iso, toks[0], stated)
      }
      if (k) break
    }
    const g = GTITLE.get(title)
    if (learn && k && g)
      getOr(
        getOr(OBS, k, () => new Map()),
        iso,
        () => new Counter(),
      ).add(g)
    const end = end0 + consumed.length + (pm ? pm.index + pm[0].length : 0)
    out.push([mt.index, k, stated, end])
  }
  return out
}

function partyOf(k: string, w: string): string | null {
  const i = WP_ORDER.indexOf(w)
  for (let dist = 0; dist < WP_ORDER.length; dist++) {
    for (const j of [i - dist, i + dist]) {
      if (j < 0 || j >= WP_ORDER.length) continue
      const c = R.party.get(`${k}\u0000${WP_ORDER[j]}`)
      if (c?.size) {
        const p = c.top()
        if (partyOk(p, w)) return p
      }
    }
  }
  return null
}

const TL = new Map<string, [string, string][]>()
function timeline(k: string): [string, string][] {
  let out = TL.get(k)
  if (out) return out
  const dated = R.dated.get(k) ?? new Map<string, Counter<string>>()
  const overall = new Counter<string>()
  for (const c of dated.values()) overall.update(c)
  const raw: [string, string][] = []
  for (const d of [...dated.keys()].sort()) {
    const ok = [...(dated.get(d) as Counter<string>)].filter(([q]) => partyOk(q, wp(d)))
    if (!ok.length) continue
    const top = Math.max(...ok.map(([, n]) => n))
    const tied = ok.filter(([, n]) => n === top).map(([q]) => q)
    const last = raw[raw.length - 1]
    const p = last && tied.includes(last[1]) ? last[1] : maxBy(tied, q => overall.count(q))
    raw.push([d, p])
  }
  out = smoothSlips(raw)
  TL.set(k, out)
  return out
}

function partyAt(k: string, iso: string): string | null {
  const w = wp(iso)
  const tl = timeline(k).filter(([d]) => wp(d) === w)
  // without the older texts, a member who comes back with another Fraktion is known only from the member lists
  if (!tl.length) return (OLD && w === WP_ORDER[WP_ORDER.length - 1] ? currentParty(k) : null) ?? partyOf(k, w)
  const before = tl.filter(([d]) => d <= iso).map(([, p]) => p)
  return before.length ? before[before.length - 1] : tl[0][1]
}

// the normalized text and where each page starts in it (pdftotext separates pages with \f). norm() of a page can
// depend on its neighbours (a hyphenated word, a page number), but never across the middle of a run of six
// lower-case letters, so the text is normalized once in pieces cut there instead of once per page from the top
const RUN = re('[a-zäöüß]{6}')
function lastCut(s: string): number {
  // the last run is nearly always within the last lines of the page
  for (const from of [Math.max(0, s.length - 400), 0]) {
    const m = finditer(RUN, s.slice(from)).at(-1)
    if (m) return from + m.index + 3
  }
  return 0
}
function pages(raw: string): { t: string; pstart: number[] } {
  const pstart = [0]
  let t = ''
  let done = 0
  let cut = 0
  for (const pg of raw.split('\f').slice(0, -1)) {
    cut += pg.length + 1
    const c = done + lastCut(raw.slice(done, cut))
    t += norm(raw.slice(done, c))
    done = c
    pstart.push(t.length + norm(raw.slice(done, cut)).length)
  }
  return { t: t + norm(raw.slice(done)), pstart }
}
const PAGES = new Map([...RAW].map(([sid, raw]) => [sid, pages(raw)]))

// a published person's key is the name itself. Party and gender count as observed where the published rows have them,
// the gender in the last of these sessions, so that a later form of address in new minutes takes precedence
for (const [sid, people] of [...SEEN].sort(([a], [b]) => (a < b ? 1 : -1))) {
  for (const [n, p] of people) {
    R.observeParty(n, sid, p)
    const g = OLD?.gender[n]
    if (!g || OBS.has(n)) continue
    R.genderOf(n).add(g)
    OBS.set(n, new Map([[sid, new Counter([[g, 1]])]]))
  }
}
for (const [iso, { t }] of PAGES) refs(t, iso, true)
R.stats.clear()

type SessionRecord = {
  id: string
  d: string
  g: number
  wp: string
  dur: number | null
  prot: boolean
  pdf: string | null
  words?: number
}
type Speech = [sid: string, name: string, party: string, topic: string, page: number]
type Motion = [
  sid: string,
  parties: string[],
  topic: string,
  outcome: string,
  date: string,
  title: string | null,
  page: number | null,
  vorlage: string | null,
  kvonr: string | null,
  // the first member of an antragstellende Fraktion to speak under the Antrag in the minutes: [name, party]
  by: [string, string] | null,
]
type Vote = [sid: string, outcome: string, topic: string]
type Disrupt = [sid: string, type: string, name: string | null, party: string | null, topic: string, page: number]

const members = new Map<string, [string, string, Counter<string>]>()
// normalized minutes text and its page starts, everyone who speaks ([position, name, party], in order) and where
// each vote ("Abstimmungsergebnis") starts, for placing agenda items in the minutes later
type Minutes = { t: string; pstart: number[]; spk: [number, string, string][]; votes: number[] }
const MINUTES = new Map<string, Minutes>()
// the first member of one of the Fraktionen ps to speak after position at and before the next vote
function firstSpeaker(m: Minutes, at: number, ps: string[]): [string, string] | null {
  const end = m.votes.find(v => v > at) ?? Infinity
  const hit = m.spk.find(([pos, , p]) => pos > at && pos < end && ps.includes(p))
  return hit ? [hit[1], hit[2]] : null
}
const recs = {
  sessions: [] as SessionRecord[],
  speech: [] as Speech[],
  motions: [] as Motion[],
  votes: [] as Vote[],
  disrupt: [] as Disrupt[],
}
const KEYS = new Map<string, string>()
const NOPARTY = new Counter<string>()
const DIS: [string, RegExp][] = (
  [
    ['Geschäftsordnungsantrag', 'geschäftsordnungsantrag|zur geschäftsordnung'],
    ['Persönliche Erklärung', 'persönliche erklärung'],
    ['Zwischenruf', 'zwischenruf'],
    ['Ordnungsruf', 'ordnungsruf'],
    [
      'Getrennte/geheime Abstimmung beantragt',
      'beantragt (?:eine )?(?:getrennte|geheime|namentliche) abstimmung|(?:getrennte|geheime|namentliche) abstimmung beantragt',
    ],
  ] as const
).map(([t, r]) => [t, re(r)])
const ABGELEHNT = re('abgelehnt|nicht beschlossen|nicht be- schlossen')
const MEHRHEIT = re('mehrheit|ja-stimmen|beschlossen|zugestimmt')
const VERTAGT = re('vertagt|zurückgestellt|zurückgezogen|verwiesen|abgesetzt|geschoben')
/** the result of a vote from the lower-cased text after "Abstimmungsergebnis" (or the RIS's "Beschluss") */
function outcomeOf(r: string): string {
  if (r.slice(0, 60).includes('kenntnis')) return 'Kenntnisnahme'
  if (search(ABGELEHNT, r.slice(0, 120))) return 'Abgelehnt'
  if (r.slice(0, 90).includes('einstimmig')) return 'Einstimmig'
  if (search(MEHRHEIT, r.slice(0, 120))) return 'Mehrheitlich'
  if (search(VERTAGT, r.slice(0, 120))) return 'Vertagt'
  return 'Sonstiges'
}
const ANTRAG = re(String.raw`Antrag (?:der|des|von) ([^;:]{3,90}?) vom (\d\d\.\d\d\.\d{4})`)
const VOTE = 'Abstimmungsergebnis'
// the agenda item a Fraktionsantrag belongs to is titled between its number and "hier: Antrag der …":
// "29. Optimierung der Haltestellen vor Ampeln hier: Antrag der Ratsfraktion …" or, in older minutes,
// "Zu Punkt 7 Aufbau einer Verwaltungseinheit …; hier: Antrag …"
const ITEM_ZU = re(String.raw`Zu (?:Punkt|TOP)\s+(?:\d{1,3}(?:\.\d{1,2})*\.?\s+)?`)
const ITEM_DOT = re(String.raw`(?:^|[\s)])(?:TOP\s*)?\d{1,3}\.(?:\d{1,2}\.?)*\s+(?=[A-ZÄÖÜ„"»])`)
const ITEM_BARE = re(String.raw`(?:^|[^:\d\s]\s|\)\s)\d{1,3}\s+(?=[A-ZÄÖÜ„"»][a-zäöüß])`)
const ITEM_TAIL = re(
  String.raw`(?:[\s;,:–-]*(?:\d{1,3}(?:\.\d{1,2})+\.?)?\s*(?:hier|Hier|HIER)\s*:?\s*(?:(?:gemeinsamer|Gemeinsamer|interfraktioneller|Interfraktioneller)\s*)?|[\s;,:–-]+)$`,
)
const NOT_A_TITLE = re(String.raw`Stimmen|beschlossen|abgelehnt|\bBeschluss\b|zum Tagesordnungspunkt \d|\bvertagt\b`)
// the first segment is the end of the preamble, where the item closest to the Antrag is the last one listed
function motionTitle(head: string, last: boolean): string | null {
  const pick = (r: RegExp) => {
    const ms = finditer(r, head)
    return last ? ms.at(-1) : ms[0]
  }
  const m = finditer(ITEM_ZU, head).at(-1) ?? pick(ITEM_DOT) ?? pick(ITEM_BARE)
  if (!m) return null
  const t = sub(ITEM_TAIL, '', head.slice(m.index + m[0].length)).trim()
  // ran over an earlier item that had its own Antrag: the item closest to this Antrag is the last one
  if (!last && search(ANTRAG, t)) return motionTitle(head, true)
  return t.length >= 4 && t.length <= 300 && !search(NOT_A_TITLE, t) ? t : null
}
// the attendance list at the top of the minutes runs from "Anwesende:" to the agenda or to the chair opening the
// meeting ("Die Vorsitzende, Ratsfrau X, eröffnet …"), which still counts
const ATTENDANCE = re(String.raw`\bAnwesend\w*\s*:`)
const AGENDA = re(
  String.raw`\b(?:Tagesordnung|Protokollierung|Öffentliche[rn]? (?:Teil|Sitzung)|(?:Die|Der) Vorsitzende|(?:\S+\s+){0,3}(?:eröffnet|begrüßt))\b`,
)
function attendance(t: string): [number, number] {
  const a = search(ATTENDANCE, t.slice(0, 1000))
  const b = a && search(AGENDA, t.slice(a.index))
  return a && b ? [a.index, a.index + b.index] : [0, 0]
}

// the session list (si0041.asp) has typos such as 02:00-18:20 for a meeting from 17:00 to 18:20, and gives the
// planned start. The minutes record when the meeting began and ended, so their times take precedence when both exist
const BEGINN = re(String.raw`\bBeginn(?: der Sitzung)?:?\s*(\d{1,2})[:.](\d\d)\s*Uhr`)
const ENDE = re(String.raw`\bEnde(?: der Sitzung)?:?\s*(\d{1,2})[:.](\d\d)\s*Uhr`)
const clock = (h: string, m: string) => Number(h) * 60 + Number(m)
function duration(start: number, end: number): number | null {
  const endsAfterMidnight = end < start && start >= 12 * 60
  const minutes = endsAfterMidnight ? end + 24 * 60 - start : end - start
  return minutes > 0 ? minutes : null
}
function minutesDuration(raw: string): number | null {
  const b = search(BEGINN, raw)
  const e = b && search(ENDE, raw.slice(b.index))
  return b && e ? duration(clock(b[1], b[2]), clock(e[1], e[2])) : null
}
const hhmm = (t: string) => clock(t.slice(0, 2), t.slice(3, 5))
const listDuration = (x: Session) => (x.start && x.end ? duration(hhmm(x.start), hhmm(x.end)) : null)

for (const x of sess) {
  const iso = x.sid
  const f = x.txt
  const prot = existsSync(f)
  const raw = RAW.get(iso) ?? ''
  const srec: SessionRecord = {
    id: iso,
    d: x.iso,
    g: x.g,
    wp: wp(iso),
    dur: (prot ? minutesDuration(raw) : null) ?? listDuration(x),
    prot,
    pdf: minutesId(x.docs),
  }
  recs.sessions.push(srec)
  const kept = KEPT.get(iso)
  if (kept) {
    // the document the rows come from, also when a newer one could not be loaded: the next import tries it again
    Object.assign(srec, { dur: kept.dur, prot: true, pdf: srec.pdf && kept.pdf, words: kept.words })
    const speech = OLD_SPEECH.get(iso) ?? []
    const disrupt = OLD_DISRUPT.get(iso) ?? []
    recs.speech.push(...speech)
    recs.votes.push(...(OLD_VOTES.get(iso) ?? []))
    recs.disrupt.push(...disrupt)
    for (const n of [...speech.map(row => row[1]), ...disrupt.map(row => row[2])]) if (n) KEYS.set(n, n)
  }
  if (!prot) continue
  const { t, pstart } = PAGES.get(iso) as { t: string; pstart: number[] }
  srec.words = split(t).length
  const page = (pos: number): number => bisectRight(pstart, pos)
  const [attFrom, attTo] = attendance(t)
  const segs = t.split(VOTE)
  const segoff: number[] = []
  let o = 0
  for (const sg of segs) {
    segoff.push(o)
    o += sg.length + VOTE.length
  }
  segoff[0] = Math.max(0, segs[0].length - 3000)
  segs[0] = segs[0].slice(-3000)
  let lasttp: string | null = null
  // the topic of the previous segment, which the vote opening the next one is about
  let segtp = ''
  const mins: Minutes = { t, pstart, spk: [], votes: segoff.slice(1).map(off => off - VOTE.length) }
  MINUTES.set(iso, mins)
  for (const [i, seg] of segs.entries()) {
    if (i > 0) {
      const r = seg.slice(0, 200).toLowerCase()
      const c = outcomeOf(r)
      const prev = segs[i - 1]
      let tp = segtp
      if (prev.length < 400 && i > 1 && lasttp) tp = lasttp
      lasttp = tp
      recs.votes.push([iso, c, tp])
      const mm = search(ANTRAG, prev.slice(0, 1500))
      if (mm) {
        const ps = parties(mm[1])
        // the first segment is cut to its last 3000 characters, which can cut off the title as well
        const at = segoff[i - 1] + mm.index
        const head = i > 1 ? prev.slice(0, mm.index) : t.slice(Math.max(0, at - 1500), at)
        if (ps.length)
          recs.motions.push([
            iso,
            ps,
            tp,
            c,
            mm[2],
            motionTitle(head, i === 1),
            page(at),
            null,
            null,
            firstSpeaker(mins, at, ps),
          ])
      }
    }
    if (i === segs.length - 1) continue
    const title = i > 0 ? seg.slice(0, 200) : seg.slice(-1200)
    const tp = itemTopic(x.g, title, seg)
    segtp = tp
    const seen = new Set<string>()
    for (const [pos, k, st] of speaking(seg, refs(seg, iso))) {
      if (k === null || (segoff[i] + pos >= attFrom && segoff[i] + pos < attTo)) continue
      const stated = st && !partyOk(st, srec.wp) ? null : st
      const p = partyAt(k, iso) ?? stated ?? (srec.wp === WP_ORDER[WP_ORDER.length - 1] ? currentParty(k) : null)
      if (!p) {
        NOPARTY.add(NAME(k))
        continue
      }
      if (stated) {
        const entry = (): [string, string, Counter<string>] => [NAME(k), srec.wp, new Counter()]
        getOr(members, `${NAME(k)}\u0000${srec.wp}`, entry)[2].add(p)
      }
      mins.spk.push([segoff[i] + pos, NAME(k), p])
      if (!seen.has(k)) {
        seen.add(k)
        KEYS.set(NAME(k), k)
        recs.speech.push([iso, NAME(k), p, tp, page(segoff[i] + pos)])
      }
    }
    const low = seg.toLowerCase()
    for (const [typ, rx] of DIS) {
      for (const md of finditer(rx, low)) {
        const from = Math.max(0, md.index - 220)
        const ctx = seg.slice(from, md.index + md[0].length + 60)
        const off = md.index - from
        let who: [string | null, string] | null = null
        const sp = refs(ctx, iso)
          .filter(([, k]) => k)
          .map(([q, k, st]): [number, string, string | null] => [q, k as string, partyAt(k as string, iso) ?? st])
          .filter(([, , p]) => p)
        if (sp.length) {
          const [, k, p] = minBy(sp, ([q]) => Math.abs(q - off))
          who = [NAME(k), p as string]
          KEYS.set(NAME(k), k)
        } else {
          const ps = parties(ctx.slice(150, 300))
          if (ps.length === 1) who = [null, ps[0]]
        }
        recs.disrupt.push([iso, typ, who?.[0] ?? null, who?.[1] ?? null, tp, page(segoff[i] + md.index)])
      }
    }
  }
}

function dedupe<T>(xs: T[], key: (x: T) => unknown): T[] {
  const u = new Map<unknown, T>()
  for (const x of xs) if (!u.has(key(x))) u.set(key(x), x)
  return [...u.values()]
}
recs.motions = dedupe(recs.motions, m => JSON.stringify([m[0], m[4], m[1]]))

// Where the RIS has a session's agenda (si0057.asp, saved by fetch.ts), its Fraktionsanträge come from there: the
// official title of the agenda item, its Vorlage and the "Beschluss" the RIS records. The Antrag found in the
// minutes for the same Antrag (same date and Fraktionen) still gives the topic, the PDF page and, where the
// RIS has no Beschluss, the result. Sessions without an agenda keep the Anträge found in the minutes.
const AGENDA_LEAD = re(String.raw`^[\s;,:–)-]+`)
function agendaTitle(title: string, m: AgendaAntrag): string {
  const before = sub(ITEM_TAIL, '', title.slice(0, m.index)).trim()
  const after = sub(AGENDA_LEAD, '', title.slice(m.index + m.length)).trim()
  return before.length >= 4 ? before : after.length >= 4 ? after : title
}
/** The title of an agenda item without the Antrag; empty if the item has no title of its own. */
const itemTitle = (title: string, m: AgendaAntrag | null): string =>
  m ? trimTitle(title.slice(0, m.index)) || trimTitle(sub(AGENDA_LEAD, '', title.slice(m.index + m.length))) : title
// where the minutes deal with an agenda item: the last place its title appears (the first is usually the table of
// contents), as page and the first speaker of the antragstellende Fraktionen there
function placeInMinutes(sid: string, title: string, ps: string[]): [page: number | null, by: [string, string] | null] {
  const m = MINUTES.get(sid)
  const head = norm(title).slice(0, 60)
  const at = m && head.length >= 12 ? m.t.lastIndexOf(head) : -1
  return m && at >= 0 ? [bisectRight(m.pstart, at), firstSpeaker(m, at, ps)] : [null, null]
}
// the sections of a session's agenda items in its minutes
function sections(sid: string, items: readonly AgendaItem[]): Map<AgendaItem, Section> {
  const out = new Map<AgendaItem, Section>()
  const m = MINUTES.get(sid)
  if (!m) return out
  const from = debateStart(m.t)
  const debate = letters(m.t.slice(from))
  const at = items.flatMap(it => {
    const h = findHeading(m.t, debate, from, it.title)
    return h === null ? [] : [{ it, h }]
  })
  const headings = at.map(a => a.h)
  for (const { it, h } of at) {
    const s = section(m.t, h, it.title, headings)
    if (s) out.set(it, s)
  }
  return out
}
function leader(m: Minutes, s: Section, ps: string[]): [string, string] | null {
  const hit = m.spk.find(([pos, , p]) => pos > s.start && pos < s.end && ps.includes(p) && !notSpeaking(m.t, s, pos))
  return hit ? [hit[1], hit[2]] : null
}
// tolerates dates with and without leading zeros (1.6.2026 and 01.06.2026)
const dmy = (d: string) => d.split('.').map(Number).join('.')
const sameDate = (a: string, b: string) => dmy(a) === dmy(b)
const sameDay = (a: string, b: string) => sameDate(a.slice(0, a.lastIndexOf('.')), b.slice(0, b.lastIndexOf('.')))
// the RIS records a Beschluss in a fixed vocabulary ("Mit Stimmenmehrheit abgelehnt", "Einstimmiger Beschluss", "Vom
// Antragsteller zurückgezogen", "An den Rat verwiesen" …). Where it doesn't say how the vote went ("Siehe
// Niederschrift", "Getrennte Abstimmung", no Beschluss yet), the Antrag found in the minutes decides.
const RIS_OUTCOMES: [RegExp, string][] = [
  [re(String.raw`abgelehnt|nicht empfohlen`), 'Abgelehnt'],
  [re('kenntnis'), 'Kenntnisnahme'],
  [re('^einstimmig'), 'Einstimmig'],
  [re('mehrheit'), 'Mehrheitlich'],
  [re('vertagt|verschoben|geschoben|verwiesen|verweisung|zurückgestellt'), 'Vertagt'],
  [re('zurückgezogen|ohne abstimmung|ohne beschluss|zusage|beantwortung'), 'Sonstiges'],
]
const agendaOf = (x: Sess): AgendaItem[] => {
  const file = `${S}/${x.g}/agenda/${x.iso}_${x.ksinr}.json`
  return existsSync(file) ? (JSON.parse(read(file)) as AgendaItem[]) : []
}
const risSaid = (b: string): string | undefined => RIS_OUTCOMES.find(([r]) => search(r, b))?.[1]
function risOutcome(beschluss: string | null, twin: Motion | undefined): string {
  const b = (beschluss ?? '').toLowerCase()
  const said = risSaid(b)
  if (said) return said
  // "Mit Änderung beschlossen": adopted, the minutes tell whether unanimously
  if (b.includes('beschlossen')) return twin?.[3] === 'Einstimmig' ? 'Einstimmig' : 'Mehrheitlich'
  return twin?.[3] ?? 'Sonstiges'
}
// The RIS's Beschluss can contradict the vote in the minutes: some meetings have "Zur Kenntnis genommen" on nearly
// every item, and "Einfache Mehrheit" doesn't say for or against. The recorded vote wins then, unless the RIS says the
// Antrag was put off or withdrawn: what was voted on in such a section may be just that.
function resultOf(
  decided: Decision['result'] | undefined,
  beschluss: string | null,
  recorded: string | undefined,
  twin: Motion | undefined,
): string {
  if (decided && decided !== 'ris') return decided
  const said = risSaid((beschluss ?? '').toLowerCase())
  return recorded && said !== 'Vertagt' && said !== 'Sonstiges' ? recorded : risOutcome(beschluss, twin)
}
// Published Anträge stand in where the agenda is not loaded and, for kept minutes, always: their results come from the
// text of the minutes
for (const x of OLD ? sess : []) {
  const old = OLD_MOTIONS.get(x.sid) ?? []
  if (!old.length || (!KEPT.has(x.sid) && agendaOf(x).length)) continue
  const same = (a: Motion, b: Motion) => sameDate(a[4], b[4]) && a[1].join() === b[1].join()
  recs.motions = [...recs.motions.filter(m => m[0] !== x.sid || !old.some(o => same(o, m))), ...old]
}
{
  const agendas = new Map<Sess, AgendaItem[]>()
  // the date the agendas give each Antrag, by its Vorlage
  const dates = new Map<string, string>()
  for (const x of sess) {
    const items = agendaOf(x)
    if (items.length) agendas.set(x, items)
    for (const it of items) {
      const mm = it.kvonr ? agendaAntrag(it.title, x.iso) : null
      if (it.kvonr && mm?.usual) dates.set(`${it.kvonr} ${parties(mm.by).join()}`, mm.date)
    }
  }
  // when an Antrag was filed: another agenda may have the date this one garbles ("09.04.208"), and in January the old
  // year slips in, which shows where other Anträge on the agenda have the same day a year later
  const filedOn = (it: AgendaItem, mm: AgendaAntrag, ps: string[], others: string[]): string => {
    const elsewhere = mm.yearInferred && dates.get(`${it.kvonr} ${ps.join()}`)
    if (elsewhere) return elsewhere
    const next = `${mm.date.slice(0, -4)}${Number(mm.date.slice(-4)) + 1}`
    return next.slice(3, 5) === '01' && others.some(d => sameDate(d, next)) ? next : mm.date
  }
  const fromMinutes = new Map<string, Motion[]>()
  for (const m of recs.motions) getOr(fromMinutes, m[0], () => []).push(m)
  const official: Motion[] = []
  const leftover: Motion[] = []
  const covered = new Set<string>()
  for (const [x, items] of agendas) {
    if (KEPT.has(x.sid)) {
      // the RIS may have recorded a result since, for an Antrag whose minutes give none
      recs.motions = recs.motions.map((m): Motion => {
        if (m[0] !== x.sid || m[3] !== 'Sonstiges' || !m[8]) return m
        const [it, another] = items.filter(i => i.kvonr === m[8])
        if (!it || another) return m
        const c = resultOf(decision(x.sid, it.nr, m[1])?.result, it.beschluss, undefined, m)
        return m.with(3, c) as Motion
      })
      continue
    }
    covered.add(x.sid)
    const pool = [...(fromMinutes.get(x.sid) ?? [])]
    const found = items.flatMap(it => {
      const mm = agendaAntrag(it.title, x.iso)
      const ps = mm ? parties(mm.by) : []
      return mm && ps.length ? [{ it, mm, ps }] : []
    })
    // Anträge with the usual date choose their twin first. The others only take one of the same Fraktionen: their
    // date is less certain, and a twin taken from another Antrag would drop out of the data
    const twins = new Map<AgendaItem, Motion>()
    for (const { it, mm, ps } of [...found.filter(f => f.mm.usual), ...found.filter(f => !f.mm.usual)]) {
      const key = JSON.stringify(ps)
      const find = (same: (a: string, b: string) => boolean, anyone = false) =>
        pool.findIndex(m => same(m[4], mm.date) && (anyone || JSON.stringify(m[1]) === key))
      let k = find(sameDate)
      if (k < 0 && mm.usual) k = find(sameDate, true)
      if (k < 0 && mm.yearInferred) k = find(sameDay)
      if (k >= 0) twins.set(it, pool.splice(k, 1)[0])
    }
    const m = MINUTES.get(x.sid)
    const placed = sections(x.sid, items)
    for (const { it, mm, ps } of found) {
      const twin = twins.get(it)
      const at = placed.get(it)
      const byHand = decision(x.sid, it.nr, ps)
      const decided = byHand?.result
      if (decided === 'leaveOut') continue
      const recorded = decided !== 'ris' && m && at ? minutesResult(m.t, at, ps, parties) : null
      if (!mm.usual) {
        const page = m && at ? bisectRight(m.pstart, at.start) : null
        // a twin from another place (the preamble) has the topic of that place
        const last = m && at ? bisectRight(m.pstart, at.end) : null
        const near = twin?.[6] && page && last && twin[6] >= page && twin[6] <= last
        const above = items.find(i => i.nr === it.nr.slice(0, it.nr.lastIndexOf('.')))
        const title = itemTitle(it.title, mm) || itemTitle(above?.title ?? '', agendaAntrag(above?.title ?? '', x.iso))
        official.push([
          x.sid,
          ps,
          near ? twin[2] : itemTopic(x.g, title, it.title),
          resultOf(decided, it.beschluss, recorded?.result, twin),
          filedOn(
            it,
            mm,
            ps,
            found.map(f => f.mm.date),
          ),
          title,
          byHand?.page ?? page,
          it.vorlage,
          it.kvonr,
          m && at ? leader(m, at, ps) : null,
        ])
        continue
      }
      const title = agendaTitle(it.title, mm)
      // only a recorded vote overrides the agenda here, not that the minutes note, withdraw or move an item
      const c = resultOf(decided, it.beschluss, recorded?.voted ? recorded.result : undefined, twin)
      const tp = twin?.[2] ?? itemTopic(x.g, title, it.title)
      // a twin matched on the date alone may be another Antrag of other Fraktionen: its speaker doesn't count then
      const [page, by] = twin
        ? [twin[6], twin[9] && ps.includes(twin[9][1]) ? twin[9] : null]
        : placeInMinutes(x.sid, it.title, ps)
      official.push([x.sid, ps, tp, c, mm.date, title, page, it.vorlage, it.kvonr, by])
    }
    // Anträge in the minutes without an agenda item of their own (Änderungsanträge, Tischvorlagen, Anträge
    // filed under a Verwaltungsvorlage) stay as the minutes have them
    leftover.push(...pool)
  }
  const before = recs.motions.length
  recs.motions = [...official, ...leftover, ...recs.motions.filter(m => !covered.has(m[0]))].sort((a, b) =>
    a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0,
  )
  recs.motions = dedupe(recs.motions, m => JSON.stringify([m[0], m[8] ?? m[5], m[4], m[1]]))
  const fromAgenda = new Set(official)
  const agenda = recs.motions.filter(m => fromAgenda.has(m)).length
  console.log(
    `motions: ${recs.motions.length} (was ${before}), ${agenda} from ${covered.size} agendas, ${leftover.length} more from their minutes, ${recs.motions.length - agenda - leftover.length} from sessions without an agenda`,
  )
}
for (const m of recs.motions) {
  const fixed = LEADERS.find(([sid, date, title]) => m[0] === sid && m[4] === date && m[5]?.startsWith(title))
  if (fixed) m[9] = fixed[3]
}
recs.disrupt = dedupe(recs.disrupt, r => (r[2] ? JSON.stringify([r[0], r[1], r[2]]) : r))

const silent: [name: string, party: string, wp: string][] = []
{
  const counted = new Set(KEYS.values())
  const lastSession = new Map<string, Map<string, string>>()
  for (const [sid, pool] of R.sess) {
    if (GOF.get(sid) !== RAT) continue
    for (const k of pool.keys()) {
      if (counted.has(k)) continue
      const byWp = getOr(lastSession, k, () => new Map<string, string>())
      if ((byWp.get(wp(sid)) ?? '') < sid) byWp.set(wp(sid), sid)
    }
  }
  for (const [k, byWp] of lastSession) {
    for (const [w, sid] of [...byWp].sort((a, b) => WP_ORDER.indexOf(a[0]) - WP_ORDER.indexOf(b[0]))) {
      const p = partyAt(k, sid) ?? (w === WP_ORDER[WP_ORDER.length - 1] ? currentParty(k) : null)
      if (!p) continue
      silent.push([NAME(k), p, w])
      KEYS.set(NAME(k), k)
    }
  }
}

if (OLD) {
  // new names first, as in a full build, which goes from the newest session to the oldest
  const all = [...KEYS]
  const old = new Map(PUBLISHED_NAMES.map((n, i) => [n, i]))
  all.sort(([a], [b]) => (old.get(a) ?? -1) - (old.get(b) ?? -1))
  KEYS.clear()
  for (const [n, k] of all) KEYS.set(n, k)
}

const records = new Map<string, unknown>([
  ['sessions', recs.sessions],
  ['speech', recs.speech],
  ['motions', recs.motions],
  ['votes', recs.votes],
  ['disrupt', recs.disrupt],
  ['topics', [...TOPK, 'Sonstiges']],
  ['gremien', new Map([...GREMIEN].map(([g, n]) => [String(g), n]))],
  ['gender', new Map([...KEYS].map(([n, k]) => [n, genderOf(k)]))],
  ['role', new Map([...KEYS].map(([n, k]) => [n, R.all.has(k) ? 'rat' : 'sb']))],
  ['silent', silent],
])
const byKey = new Map<string, string>()
for (const n of KEYS.keys()) {
  const ws = split(n).filter(w => w !== 'Dr.')
  if (ws.length >= 2) byKey.set(spelling([ws[0]], fold(ws[ws.length - 1])), n)
}
const council: [name: string, party: string | null, role: string][] = []
for (const [first, last, fr, role] of councilMembers()) {
  const ps = search(AFD, fr) ? ['AfD'] : parties(fr)
  const c = R.canon.get(spelling(first, last))
  const known = c && NAME(Resolver.key(c))
  const name =
    (known && KEYS.has(known) ? known : byKey.get(spelling([first[0]], fold(last)))) ?? [...first, last].join(' ')
  council.push([name, ps.length === 1 ? ps[0] : null, role])
}
records.set('council', council)
const nm = new Map<string, Map<string, string | Counter<string>>>()
for (const [n, w, c] of members.values()) {
  const e = getOr(nm, n, () => new Map())
  e.set(w, c.top())
  ;(getOr(e, '_all', () => new Counter<string>()) as Counter<string>).update(c)
}
// for looking things up by hand; it needs every text
if (!OLD) writeFileSync(`${S}/namemap.json`, dumps(nm))
writeFileSync(`${S}/records.json`, dumps(records))

function tally<T>(xs: Iterable<T>, n?: number): string {
  const c = new Counter<string>()
  for (const x of xs) c.add(Array.isArray(x) ? x.join(' ') : String(x))
  return c
    .mostCommon(n)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ')
}
const GN = new Map(recs.sessions.map(r => [r.id, r.g]))
console.log('sessions per Gremium (Gremium, has minutes):', tally(recs.sessions.map(r => [r.g, r.prot])))
console.log('speech per Gremium:', tally(recs.speech.map(r => GN.get(r[0]))))
console.log('speech', recs.speech.length, 'members', new Set(recs.speech.map(r => r[1])).size)
console.log(tally(recs.speech.map(r => r[3])))
console.log(
  'votes',
  recs.votes.length,
  tally(
    recs.votes.map(r => r[2]),
    6,
  ),
)
console.log('motions', recs.motions.length)
console.log(
  'disrupt',
  recs.disrupt.length,
  tally(
    recs.disrupt.map(r => [r[1], r[3]]),
    30,
  ),
)
console.log(
  tally(
    recs.speech.map(r => [r[1], r[2]]),
    25,
  ),
)
console.log(
  'without speech',
  new Set(silent.map(r => r[0])).size,
  'members:',
  tally(silent.map(r => [r[0], r[1], r[2]])),
)
console.log('names', Object.fromEntries(R.stats))
console.log('gender', tally([...KEYS.values()].map(genderOf)))
console.log('role', tally([...KEYS.values()].map(k => (R.all.has(k) ? 'rat' : 'sb'))))
console.log(
  'no Fraktion',
  NOPARTY.size,
  'persons,',
  [...NOPARTY.values()].reduce((a, b) => a + b, 0),
  'speeches:',
  NOPARTY.mostCommon(12)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', '),
)
