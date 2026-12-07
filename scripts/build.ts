/** Reads the fetched minutes of every Gremium and extracts sessions, Wortmeldungen, motions, votes and
 * disruptions into <work>/records.json (and the per-person party map <work>/namemap.json).
 *
 *   bun scripts/build.ts work */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { GREMIEN, RAT } from './gremien.ts'
import {
  bisectRight,
  count,
  Counter,
  dumps,
  finditer,
  fullmatch,
  getOr,
  match,
  maxBy,
  minBy,
  re,
  search,
  split,
  sub,
} from './lib/py.ts'
import { fold, GENDER, type Gender, isSb, Resolver, roster, spelling, TITLE } from './names.ts'
import { minutesId, type Session } from './parse.ts'

const S = process.argv[2]
if (!S) {
  console.error('usage: bun scripts/build.ts <work dir>')
  process.exit(2)
}

// like Python's text mode: universal newlines
const read = (f: string): string => readFileSync(f, 'utf8').replace(/\r\n?/g, '\n')

type Sess = Session & { iso: string; g: number; sid: string; txt: string }

// every Gremium fetched into S/<kgrnr>/ (scripts/fetch.ts). A session is keyed by "<ISO date>#<kgrnr>_<id>":
// it sorts by date and its first 10 characters are the date, which is all wp() and the name resolver read.
const sess: Sess[] = []
for (const g of GREMIEN.keys()) {
  if (!existsSync(`${S}/${g}/sessions.json`)) continue
  for (const x of JSON.parse(read(`${S}/${g}/sessions.json`)) as Session[]) {
    const [d, m, y] = x.date.split('.')
    const iso = `${y}-${m}-${d}`
    sess.push({ ...x, iso, g, sid: `${iso}#${g}_${x.ksinr}`, txt: `${S}/${g}/txt/${iso}_${x.ksinr}.txt` })
  }
}
// newest first, as listed in the RIS: the name resolver's spelling merges depend on this order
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

/** Wahlperiode ab der konstituierenden Sitzung (z. B. 15.10.2004) */
function wp(iso: string): string {
  const d = Number(iso.slice(0, 4)) * 100 + Number(iso.slice(5, 7))
  for (const [k, v] of [
    [202511, 'XI'],
    [202011, 'X'],
    [201407, 'IX'],
    [200911, 'VIII'],
    [200410, 'VII'],
  ] as const) {
    if (d >= k) return v
  }
  return 'VI'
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

/** keyword subject of an item: the title decides, else the body (3+ hits), else 'Sonstiges'.
 * Several subjects with the same top score: one in prefer wins (the committee's), else the first listed. */
function topic(title: string, body: string, prefer: readonly string[] = []): string {
  const tl = sub(BOIL, ' ', title.toLowerCase())
  const bl = sub(BOIL, ' ', body.toLowerCase()).slice(0, 2500)
  for (const [text, need] of [
    [tl, 1],
    [bl, 3],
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

// --- the committee's subject where the keywords are silent ---------------------------------------
// Topics come from keywords. A Fachausschuss's subject only fills the gaps: in its own sessions an item without
// a keyword match (else 'Sonstiges') takes the committee's subject, and it decides ties between subjects.
// When an item moves on to the Rat (or Hauptausschuss, Finanzausschuss), the minutes name the committees that
// recommended it ("Der Ausschuss für Soziales, …, der Ausschuss für Finanzen … und der Hauptausschuss empfehlen,
// der Rat beschließt"). That is stated in the minutes, so there the first Fachausschuss in the chain gives the
// subject even over a keyword match. Committees covering two subjects pick the one the text matches best.
// Formal items (elections, appointments, minutes) stay 'Rat, Gremien & Personal'. Old names cover the
// committees' earlier Wahlperioden; Finanz-, Haupt-, Rechnungsprüfungs- and Beschwerdeausschuss have no subject.
// The Planungsausschuss also dealt with traffic until the Ausschuss für Umwelt und Mobilität (2020), the
// Sozialausschuss with refugees until the Ausschuss für Chancengerechtigkeit und Integration (2025).
const U = 'Umwelt, Klima & Energie'
const V = 'Verkehr & Mobilität'
const SI = 'Sicherheit & Ordnung'
const K = 'Kultur & Sport'
const B = 'Stadtentwicklung & Bauen'
const SO = 'Soziales & Gesundheit'
const MI = 'Migration & Integration'
// kgrnr -> subjects
const FACH = new Map<number, string[]>([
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
// (pattern on lower-case text, subjects); a committee's name as written in the minutes
const FACHNAME: [string, string[]][] = [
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
// the recommending bodies: the clause right before "empfiehlt/empfehlen", from its sentence start
const RECOMMEND = re(String.raw`([^.:;!?]{0,400}?)\s?(?:empfiehlt|empfehlen|empfeh- len)`, 'i')

/** subjects of the first Fachausschuss that recommended this item, or null */
function origin(body: string): string[] | null {
  for (const m of finditer(RECOMMEND, body)) {
    const f = search(FACHRX, m[1].toLowerCase())
    if (f) return FACHNAME[f.findLastIndex((x, i) => i > 0 && x !== undefined) - 1][1]
  }
  return null
}

/** the one of subj the text mentions most (the first listed on a tie) */
function best(subj: readonly string[], title: string, body: string): string {
  const t = sub(BOIL, ' ', `${title} ${body.slice(0, 2500)}`.toLowerCase())
  return maxBy(subj, k => count(TOP.get(k) as RegExp, t))
}

function itemTopic(g: number, title: string, body: string): string {
  const fach = FACH.get(g)
  if (fach) {
    const tp = topic(title, body, fach)
    return tp === 'Sonstiges' ? best(fach, title, body) : tp
  }
  const subj = origin(body)
  const tp = topic(title, body, subj ?? [])
  if (!subj || tp === 'Rat, Gremien & Personal' || subj.includes(tp)) return tp
  return best(subj, title, body)
}

const RAW = new Map(sess.filter(x => existsSync(x.txt)).map(x => [x.sid, read(x.txt)]))
const GOF = new Map(sess.map(x => [x.sid, x.g]))
// Two pools of people. R: Ratsmitglieder (Rat attendance lists, and in committees those listed with a council
// title). RS: sachkundige Bürger, the "Herr/Frau X" in a committee's member block – they sit in committees but
// not in the Rat. Both share what they learn about a person's party and gender (same key = same person).
const R = new Resolver(
  new Map([...RAW].map(([sid, r]) => [sid, roster(r, GOF.get(sid) === RAT ? undefined : 'council')])),
  wp,
)
const SAL = new Map<string, Gender>() // spelling -> 'm'/'f' from the salutation in a committee list
const RS = new Resolver(
  new Map([...RAW].filter(([sid]) => GOF.get(sid) !== RAT).map(([sid, r]) => [sid, roster(r, 'sb', SAL)])),
  wp,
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

// current members of each Gremium with their Fraktion (S/<g>/members.json, from fetch.ts). The RIS keeps
// these only for the current Wahlperiode, so they are a fallback for people never written with a party.
const CURRENT = new Map<string, string>() // spelling([first given name], folded surname) -> Fraktion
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

// party right after the name: "(CDU)" or ", CDU," – but not the next person in a list ("…, RH Baues (CDU)")
const PTXT = re(
  String.raw`\s*[\(,]\s*(?!(?:sB|SB|RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Herr|Frau|Bürgermeister|Oberbürgermeister|Stadt|Beigeordnete)\b)([^(),;:]{2,45})[),]`,
)
// heading of a Fraktion's group in a list of committee seats ("Mitglieder (FDP):", "Mitglied Die Grünen")
const SEATHEAD = re(
  String.raw`(?:Mitglied\w*|Stellvertret\w*|Stellv\.|Fraktion|\d+\.)\s*\(?\s*([A-ZÄÖÜ][\w/ .\-]{1,40}?)\s*\)?\s*:?\s+(?=(?:RH|RF|sB|SB|Ratsherr|Ratsfrau|Herr|Frau|[A-ZÄÖÜ]))`,
)
// Gender per person from the form of address (RF/Ratsfrau/Bürgermeisterin vs. RH/Ratsherr/Bürgermeister).
// OBS[key][iso] counts the titles a resolved reference used in that session; "Bgm." says nothing about gender.
const OBS = new Map<string, Map<string, Counter<Gender>>>()
const GTITLE = new Map([...GENDER].filter(([t]) => !t.startsWith('Bgm')))

/** The MOST RECENT session with a clear majority decides, not the all-time majority, so people whose
 * gender changed appear with their current gender throughout. */
function genderOf(k: string): Gender | null {
  const obs = OBS.get(k) ?? new Map<string, Counter<Gender>>()
  for (const iso of [...obs.keys()].sort().reverse()) {
    const c = obs.get(iso) as Counter<Gender>
    if (c.count('f') !== c.count('m')) return c.count('f') > c.count('m') ? 'f' : 'm'
  }
  const c = SB_GENDER.get(k) // sachkundige Bürger are rarely addressed with a gendered title: use "Herr"/"Frau"
  if (c && c.count('f') !== c.count('m')) return c.count('f') > c.count('m') ? 'f' : 'm'
  return null
}

/** a title+name reference: position, member key or null, stated party or null, end position */
type Ref = [pos: number, k: string | null, stated: string | null, end: number]

/** each title+name reference in seg */
function refs(seg: string, iso: string, learn = false): Ref[] {
  const out: Ref[] = []
  const rat = GOF.get(iso) === RAT
  for (const mt of finditer(TITLE, seg)) {
    const title = mt[1]
    const end0 = mt.index + mt[0].length
    const sb = isSb(title)
    // sachkundige Bürger don't sit in the Rat: mentions there are appointments ("sB X (CDU)"), which are
    // only read to learn the person's Fraktion – never counted as speech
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
      const ps = parties(c)
      if (ps.length === 1) {
        stated = ps[0]
        break
      }
    }
    if (sb && rat && stated === null) {
      // committee seats in the Rat minutes, grouped under the Fraktion: "Mitglieder (FDP): RH Baus, sB Hölters"
      // up to the title: the heading's lookahead needs it
      const hs = finditer(SEATHEAD, seg.slice(Math.max(0, mt.index - 160), end0))
      const ps = hs.length ? parties(hs[hs.length - 1][1]) : []
      if (ps.length === 1) stated = ps[0]
    }
    // an sB may also have been (or become) a Ratsmitglied: try the council pool after the sB pool
    let k: string | null = null
    for (const P of sb && rat ? [RS] : sb ? [RS, R] : [R]) {
      ;[k] = P.resolve(iso, title, text, stated, learn)
      if (k === null && P.status === 'unknown' && stated && toks.filter(t => t !== ',').length === 1) {
        // not found where expected: the one person with that surname, else a misspelling of someone
        // seated in that session ("Paul" for Pauls). Never invent a surname-only person.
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

// --- Wortmeldung or not? -------------------------------------------------------------------------
// Names also appear in attendance lists, committee appointments, election results and conflict-of-
// interest notes. A reference counts as a Wortmeldung if it stands alone (usually with a verb:
// "RH X erklärt …") or belongs to a speaker list ("Diskussionsteilnehmer: RH A (CDU), RH B (SPD)").
// Runs of three or more names without such a header are treated as lists, not speeches.
const LISTGAP = re(
  String.raw`[\s,;/.\-–]*(?:und|sowie)?[\s,;]*(?:\d+\.)?[\s,;]*(?:(?:Bisherige[sr]?|Neue[sr]?|persönlich(?:e[sr]?)?|stellv(?:ertretende[sr]?)?\.?|Stellvertr(?:eter(?:in)?)?\.?|Vertreter(?:in)?|Mitglied(?:er)?|bisher|neu)\s*:?\s*)*[\s,;]*`,
)
const SPEAKERHEAD = re(
  String.raw`(Diskussionsteilnehm\w*(?:\*innen)?|Wortmeldung\w*|Redner(?:liste|innen)?|Es sprechen|beteiligen sich|Zu (?:Tagesordnungs)?[Pp]unkt [\d.]+\s*:)\s*:?`,
)
const SENTENCE = re(
  String.raw`\b(beschlie\w*|beschlossen|Beschluss\w*|Abstimmung\w*|erklärt|fragt|bittet|teilt|stellt|führt|weist|verweist|regt)\b`,
)

/** a speaker-list header shortly before pos, with only names/officials in between */
function speakerHead(seg: string, pos: number): boolean {
  const win = seg.slice(Math.max(0, pos - 400), pos)
  const ms = finditer(SPEAKERHEAD, win)
  if (!ms.length) return false
  const last = ms[ms.length - 1]
  return !search(SENTENCE, win.slice(last.index + last[0].length))
}
const NOSPEECH_BEFORE = re(
  String.raw`(Mitglied(?:er)?|Stellvertret\w*|Stellvertr\.|stellv\.|Vertreter\w*|bisher\w*|anstelle|anstatt|Nachfolge\w*|[Ff]ür|neu\w*|gewählt\w*|benannt\w*|vorgeschlagen\w*|Kandidat\w*|Anwesend\w*|Entschuldigt\w*|Abwesend\w*)\s*:?\s*(?:\d+\.\s*)?$`,
)
const NOSPEECH_AFTER = re(
  String.raw`^[^.]{0,70}?(nicht teil|befangen|=\s*\d+\s*Stimmen|\d+\s*Stimmen|gewählt|benannt|bestellt|entsandt)`,
)
function speaking(seg: string, refList: Ref[]): Ref[] {
  const rs = [...refList].sort((a, b) => a[0] - b[0])
  const flags = rs.map(() => true)
  let i = 0
  let prevhead = false
  while (i < rs.length) {
    let j = i
    while (j + 1 < rs.length && rs[j + 1][0] - rs[j][3] < 60 && fullmatch(LISTGAP, seg.slice(rs[j][3], rs[j + 1][0])))
      j++
    // a speaker list may be split into several runs (e.g. by a line with an official's name)
    const head: boolean = speakerHead(seg, rs[i][0]) || (i > 0 && prevhead && rs[i][0] - rs[i - 1][3] < 80)
    if (j - i + 1 >= 3 && !head) {
      for (let x = i; x <= j; x++) flags[x] = false
    } else if (!head) {
      for (let x = i; x <= j; x++) {
        if (
          search(NOSPEECH_BEFORE, seg.slice(Math.max(0, rs[x][0] - 40), rs[x][0])) ||
          search(NOSPEECH_AFTER, seg.slice(rs[x][3], rs[x][3] + 90))
        )
          flags[x] = false
      }
    }
    prevhead = head
    i = j + 1
  }
  return rs.filter((_, x) => flags[x])
}

const WP_ORDER = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI']
// first Wahlperiode in which a party sat in the Rat Mönchengladbach (AfD and Piraten from 2014)
const PARTY_FROM = new Map([
  ['AfD', 'IX'],
  ['Piraten', 'IX'],
  ['Volt', 'X'],
])
const partyOk = (p: string, w: string): boolean => WP_ORDER.indexOf(w) >= WP_ORDER.indexOf(PARTY_FROM.get(p) ?? 'VI')

/** Fraktion of member k in Wahlperiode w: as stated in that WP, else the nearest WP
 * (earlier wins on ties) where it was stated – never a party that wasn't in the council yet. */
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
/** [(iso, party)] per session in which k's Fraktion is stated. Within a Wahlperiode, an isolated
 * label that differs from both the previous and the next labelled session (which agree) is treated
 * as a mislabel; anything else stands – so real switches (Gutowski: Piraten -> FDP in Dec 2016) and
 * sparse but correct labels (Schoutz: AfD in 2014) are kept. */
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
    // tie within a session: stay with the previous session's Fraktion, else the overall dominant one
    const last = raw[raw.length - 1]
    const p = last && tied.includes(last[1]) ? last[1] : maxBy(tied, q => overall.count(q))
    raw.push([d, p])
  }
  out = raw.map(([d, p], i) => {
    const prev = i > 0 && wp(raw[i - 1][0]) === wp(d) ? raw[i - 1] : null
    const nxt = i + 1 < raw.length && wp(raw[i + 1][0]) === wp(d) ? raw[i + 1] : null
    return [d, prev && nxt && prev[1] === nxt[1] && nxt[1] !== p ? prev[1] : p]
  })
  TL.set(k, out)
  return out
}

/** Fraktion of k at a session: the smoothed stated Fraktion at or before that date within the same
 * Wahlperiode (else the next one after it), falling back to partyOf for WPs without any label. */
function partyAt(k: string, iso: string): string | null {
  const w = wp(iso)
  const tl = timeline(k).filter(([d]) => wp(d) === w)
  if (!tl.length) return partyOf(k, w)
  const before = tl.filter(([d]) => d <= iso).map(([, p]) => p)
  return before.length ? before[before.length - 1] : tl[0][1]
}

for (const [iso, raw] of RAW) refs(norm(raw), iso, true)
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
type Motion = [sid: string, parties: string[], topic: string, outcome: string, date: string]
type Vote = [sid: string, outcome: string, topic: string]
type Disrupt = [sid: string, type: string, name: string | null, party: string | null, topic: string, page: number]

// display name and Wahlperiode -> stated parties
const members = new Map<string, [string, string, Counter<string>]>()
const recs = {
  sessions: [] as SessionRecord[],
  speech: [] as Speech[],
  motions: [] as Motion[],
  votes: [] as Vote[],
  disrupt: [] as Disrupt[],
}
const KEYS = new Map<string, string>() // display name -> member key
const NOPARTY = new Counter<string>() // speakers dropped because their Fraktion is unknown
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
const ANTRAG = re(String.raw`Antrag (?:der|des|von) ([^;:]{3,90}?) vom (\d\d\.\d\d\.\d{4})`)
const VOTE = 'Abstimmungsergebnis'

for (const x of sess) {
  const iso = x.sid
  let dur: number | null = null
  if (x.start && x.end) {
    const [ah, am] = x.start.split(':').map(Number)
    const [bh, bm] = x.end.split(':').map(Number)
    const minutes = bh * 60 + bm - (ah * 60 + am)
    dur = minutes > 0 ? minutes : null
  }
  const f = x.txt
  const srec: SessionRecord = {
    id: iso,
    d: x.iso,
    g: x.g,
    wp: wp(iso),
    dur,
    prot: existsSync(f),
    pdf: minutesId(x.docs),
  }
  recs.sessions.push(srec)
  if (!srec.prot) continue
  const raw = read(f)
  const t = norm(raw)
  srec.words = split(t).length
  // pdftotext separates pages by \f: offsets of each page start in the normalized text
  const pstart = [0]
  let cut = 0
  for (const pg of raw.split('\f').slice(0, -1)) {
    cut += pg.length + 1
    pstart.push(norm(raw.slice(0, cut)).length)
  }
  const page = (pos: number): number => bisectRight(pstart, pos)
  // agenda items end at their vote result; the first segment holds the attendance list and the agenda,
  // of which only the last 3000 characters (the first item) are read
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
  for (const [i, seg] of segs.entries()) {
    if (i > 0) {
      const r = seg.slice(0, 200).toLowerCase()
      let c: string
      if (r.slice(0, 60).includes('kenntnis')) c = 'Kenntnisnahme'
      else if (search(ABGELEHNT, r.slice(0, 120))) c = 'Abgelehnt'
      else if (r.slice(0, 90).includes('einstimmig')) c = 'Einstimmig'
      else if (search(MEHRHEIT, r.slice(0, 120))) c = 'Mehrheitlich'
      else if (search(VERTAGT, r.slice(0, 120))) c = 'Vertagt'
      else c = 'Sonstiges'
      const prev = segs[i - 1]
      const title = i > 1 ? prev.slice(0, 200) : prev.slice(-1200)
      let tp = itemTopic(x.g, title, prev)
      if (prev.length < 400 && i > 1 && lasttp) tp = lasttp
      lasttp = tp
      recs.votes.push([iso, c, tp])
      const mm = search(ANTRAG, prev.slice(0, 1500))
      if (mm) {
        const ps = parties(mm[1])
        if (ps.length) recs.motions.push([iso, ps, tp, c, mm[2]])
      }
    }
    if (i === segs.length - 1) continue
    const title = i > 0 ? seg.slice(0, 200) : seg.slice(-1200)
    const tp = itemTopic(x.g, title, seg)
    const seen = new Set<string>()
    for (const [pos, k, st] of speaking(seg, refs(seg, iso))) {
      if (k === null) continue
      const stated = st && !partyOk(st, srec.wp) ? null : st
      // the timeline already contains every stated label; using it (rather than this mention's own
      // label) drops the occasional neighbour's label and handles switches within a Wahlperiode
      const p = partyAt(k, iso) ?? stated ?? (srec.wp === WP_ORDER[WP_ORDER.length - 1] ? currentParty(k) : null)
      if (!p) {
        NOPARTY.add(NAME(k))
        continue
      }
      if (stated) {
        const entry = (): [string, string, Counter<string>] => [NAME(k), srec.wp, new Counter()]
        getOr(members, `${NAME(k)}\u0000${srec.wp}`, entry)[2].add(p)
      }
      if (!seen.has(k)) {
        seen.add(k)
        KEYS.set(NAME(k), k)
        recs.speech.push([iso, NAME(k), p, tp, page(segoff[i] + pos)])
      }
    }
    // disruptions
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

/** the first of each group of records with the same key, in their order */
function dedupe<T>(xs: T[], key: (x: T) => unknown): T[] {
  const u = new Map<unknown, T>()
  for (const x of xs) if (!u.has(key(x))) u.set(key(x), x)
  return [...u.values()]
}
recs.motions = dedupe(recs.motions, m => JSON.stringify([m[0], m[4], m[1]]))
// dedupe disruptions per session/type/name
recs.disrupt = dedupe(recs.disrupt, r => (r[2] ? JSON.stringify([r[0], r[1], r[2]]) : r))

const records = new Map<string, unknown>([
  ['sessions', recs.sessions],
  ['speech', recs.speech],
  ['motions', recs.motions],
  ['votes', recs.votes],
  ['disrupt', recs.disrupt],
  ['topics', [...TOPK, 'Sonstiges']],
  ['gremien', new Map([...GREMIEN].map(([g, n]) => [String(g), n]))],
  ['gender', new Map([...KEYS].map(([n, k]) => [n, genderOf(k)]))],
  // Ratsmitglied if ever listed or addressed as one, else sachkundige/r Bürger/in
  ['role', new Map([...KEYS].map(([n, k]) => [n, R.all.has(k) ? 'rat' : 'sb']))],
])
const nm = new Map<string, Map<string, string | Counter<string>>>()
for (const [n, w, c] of members.values()) {
  const e = getOr(nm, n, () => new Map())
  e.set(w, c.top())
  ;(getOr(e, '_all', () => new Counter<string>()) as Counter<string>).update(c)
}
writeFileSync(`${S}/namemap.json`, dumps(nm))
writeFileSync(`${S}/records.json`, dumps(records))

/** a Counter's entries, most common first, as text */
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
