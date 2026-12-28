import { finditer, fullmatch, match, ratio, re, search, split, sub } from './lib/py.ts'

/** a person named in the minutes: [position, person, Fraktion given with the name, end] */
export type Ref = [pos: number, k: string | null, stated: string | null, end: number]

const LISTGAP = re(
  String.raw`[\s,;/.\-–]*(?:und|sowie)?[\s,;]*(?:\d+\.?)?[\s,;]*(?:(?:Bisherige[sr]?|Neue[sr]?|persönlich(?:e[sr]?)?|[Ss]tellv(?:ertretende[sr]?)?\.?|Stellvertr(?:eter(?:in)?)?\.?|Vertreter(?:in)?|Mitglied(?:er)?|bisher|neu)\s*:?\s*)*[\s,;]*`,
)
const SPEAKERHEAD = re(
  String.raw`(Diskussionsteilnehm\w*(?:\*innen)?|Wortmeldung\w*|(?:Wort|Rede|Diskussions)beitr[äa]g\w*|Redner(?:liste|innen)?|Es sprechen|beteiligen sich|Zu (?:Tagesordnungs)?[Pp]unkt [\d.]+\s*:)\s*:?`,
)
const SENTENCE = re(
  String.raw`\b(beschlie\w*|beschlossen|Beschluss\w*|Abstimmung\w*|erklärt|fragt|bittet|teilt|stellt|führt|weist|verweist|regt)\b`,
)

function speakerHead(seg: string, pos: number): boolean {
  const win = seg.slice(Math.max(0, pos - 400), pos)
  const last = finditer(SPEAKERHEAD, win).at(-1)
  return !!last && !search(SENTENCE, win.slice(last.index + last[0].length))
}
const NOSPEECH_BEFORE = re(
  String.raw`(Mitglied(?:er)?|Stellvertret\w*|Stellvertr\.|stellv\.|Vertreter\w*|bisher\w*|anstelle|anstatt|Nachfolge\w*|[Ff]ür|neu\w*|gewählt\w*|benannt\w*|vorgeschlagen\w*|Kandidat\w*|Anwesend\w*|Entschuldigt\w*|Abwesend\w*)\s*:?\s*(?:\d+\.\s*)?$`,
)
const NOSPEECH_AFTER = re(
  String.raw`^[^.]{0,70}?(nicht teil|befangen|=\s*\d+\s*Stimmen|\d+\s*Stimmen|gewählt|benannt|bestellt|entsandt)`,
)
const ENUM_BEFORE = re(String.raw`(?:^|\s)\d{1,2}\.\s*$`)
const ENUM_AFTER = re(String.raw`^\s*\d{1,2}\.\s+\S`)

// "RH A schlägt RH B und RF C vor.": the people proposed stand right before "vor" ("schlägt RH A vor, dass …"
// has RH A make the proposal)
const PROPOSES = re(String.raw`\bschl[äa]g\w*\b`)
const PROPOSED = re(String.raw`^\s*vor\b(?!\s*,)`)

// What follows a name once the Fraktion is skipped: "RH A (SPD)", "RH A, CDU", "RH A – B 90/Die Grünen –"
const PARTY = String.raw`(?:(?:[Dd]ie |DIE )?(?:CDU|SPD|FDP|FWG?|A[fF][dD]|L[iI][lL][oO]|VOLT|Volt|PARTEI|FRAKTION|Fraktion|PiPa(?:-\s?Gruppe)?|fraktionslos|(?:Linken?|LINKEN?)|Grünen?|GR[RÜ]+NEN?|B(?:ündnis|ÜNDNIS)?\s?90))\b`
const AFTER_NAME = re(String.raw`(?:[\s,;.()/–_-]|${PARTY}|MdL\b|(?:beide|alle)\s+${PARTY})*`)
const AFTER_PARTY = re(String.raw`(?:[\s,()/–-]|${PARTY}|MdL\b)*`)
const afterParty = (s: string): string => s.slice(match(AFTER_PARTY, s)?.[0].length ?? 0)
const afterName = (s: string): string => s.slice(match(AFTER_NAME, s)?.[0].length ?? 0)

// verbs the minutes start with a capital by mistake: "RH A Bedankt sich"
const TYPED = String.raw`(?:Bedankt|Stellt|Fragt|Bittet|Erklärt|Weist|Merkt|Möchte)\b`

// Where the name itself stops: a Ref may run on over the next words ("RH A, LiLO, erklärt für seine Gruppe,")
const NAME = re(
  String.raw`(?:sachkundige\w*\s+|stellv\w*\.?\s+|die\s+)?\S+(?:\s+(?!Stell?v|Vertret|Mitglied|Sachkundige|Beschluss|Begründung|Einheitlich|Vorschl|Nachbesetz|Verabschiedung|Seite\b|Dis[kl]ussion|Wort|Zu\b|Der\b|${TYPED}|RH\b|RF\b|Ratsherr|Ratsfrau|${PARTY})(?:[A-ZÄÖÜ][\wäöüßéğçı.’'-]*|von|van|de|den|der))*`,
)
function nameEnd(seg: string, [pos, , , end]: Ref, next: number): number {
  const stop = Math.min(end, next)
  const m = match(NAME, seg.slice(pos, stop))
  return m ? pos + sub(re(String.raw`[\s,;:.]+$`), '', m[0]).length : stop
}

// The person speaks: a verb follows ("RH A (SPD) erklärt", "RH A und RF B bitten"), their words are quoted, or the
// sentence turns around ("Daraufhin beantragt RH A"). Not every word ending in -t or -en is such a verb.
const NO_VERB = String.raw`(?:jetzt|zuletzt|erst|selbst|sonst|insgesamt|gewählt|benannt|bestellt|berufen|vorgeschlagen|entsandt|vertreten|angezeigt|verpflichtet(?!\s+(?:die|den|er|sie|Frau|Herrn?|sB)\b)|nicht|mit|seit|damit|sowie|den|einen|neuen|anstelle|statt|stimmberechtigt\w*|sachkundigen|beratende\w*|gegen|wegen|neben|zwischen|bisherigen|stellvertretende\w*|persönliche\w*|werden|wird|wurden?|unten|oben|weiterhin|vorliegen|gezogen)\b`
const VERB = re(
  String.raw`^(?:(?:und|sowie|daraufhin|ebenfalls|auch|anschließend|zunächst)\s+)?(?:(?!${NO_VERB})[a-zäöüß]{2,}(?:t|te|ten|en)|${TYPED}|kann|will|muss|weiß|beantrag|danach(?=,)|gestellt|nicht\s+(?:verstehen|nachvollziehen|zustimmen)|(?:wird|werden)\s+[^.]{0,120}?\b(?:vornehmen|zustimmen|ablehnen)|war|wäre|würde|hätte|habe|vermag|frage|wisse|ist|hat)\b`,
)
const QUOTE = re(
  String.raw`^(?:["„“”»]|\(wörtlich|:\s*(?!RH|RF|Rh\b|Rf\b|s\.?\s?B|SB|BM|Herr|Frau|Rats|Bürgermeister|Bisher|Bislang|Neue|Mitglied|[Ss]tellv|Planungs|Haupta|Ausschuss|Stimmberecht|Gäste|\d+\.|_)\S)`,
)
// "sB A und Frau B können sich anschließen"
const COMPANY = re(String.raw`^(?:(?:,|und|sowie)\s+(?:die\s+)?(?:Herrn?|Frau|R[hf])\s+(?:Dr\.\s+)?[\w-]+\s*)+`)
const TURNED = re(
  String.raw`\b(?!benennt|bestellt|bleibt|beschließt|wählt|entsendet|bestimmt|vertritt|verpflichtet|${NO_VERB})[a-zäöüß]{3,}t\s+(?:sich\s+)?(?:(?:der|die)\s+)?(?:\w*[Vv]orsitzende,?\s+)?$`,
)
// "gratuliert RF A. Sie bedankt sich", "RH A (vorsorglich) Er bezieht sich auf seine Ausführungen"
const OWN_SENTENCE = re(
  String.raw`^[^.]{0,80}\.\s+(?:Sie|Er)\s+bedankt\s+sich\b|^\w+\)\s+(?:Sie|Er)\s+bezieht\s+sich\s+auf\s+(?:seine|ihre)\s+Ausführungen\b`,
)
// "die Frage von RH A", "auf Antrag des RH A", "nach Diskussion unter Beteiligung von RH A"
const SAID_BY = re(
  String.raw`(?:[Ff]ragen?|[Aa]ntr[aä]ge?s?|[Aa]nregung(?:en)?|[Ww]unsch|[Hh]inweise?s?|[Vv]orwurf|[Bb]itte|[Bb]eitr[aäe]\w*|(?:Ä|[Aa]n|ä)(?:ußerung|merkung)(?:en)?|[Aa]ussagen?|[Aa]usführungen|Einw[aä]nd\w*|Vortrag|Stellungnahmen?|Erklärung(?:en)?|Bemerkung(?:en)?|Beteiligung|Teilnahme|Kritik|Einlassung(?:en)?|Zwischenruf|Gegenrede|[Hh]aushaltsrede)\s+(?:von|des|der|durch)\s+(?:(?:Herrn|Frau)\s+)?(?:\w*[Vv]orsitzenden,?\s+)?$|\bHinweis\s+kam\s+[^.]{0,60}\bvon\s+$|\bAntrag,\s+den\s+$`,
)
const CHAIRS = re(String.raw`(?<!\d\.\s+stellv\w*\.?\s+)[Vv]orsitzende[rn]?(?: des \w+)?,?\s*$`)

function speaks(seg: string, pos: number, end: number): boolean {
  const before = seg.slice(Math.max(0, pos - 120), pos)
  const after = afterName(seg.slice(end, end + 200))
  return !!(
    search(VERB, after) ||
    search(VERB, sub(COMPANY, '', after)) ||
    search(QUOTE, afterParty(seg.slice(end, end + 200))) ||
    search(OWN_SENTENCE, after) ||
    search(TURNED, before) ||
    search(SAID_BY, before) ||
    search(CHAIRS, before)
  )
}

// The first thing said about the person is that they leave, are absent or biased, or got a post
const DONE_TO = re(
  String.raw`^(?:(?:und|sowie|haben|hatten?|hat|ist|sind|nehmen|nimmt|erklären|erklärt|zu|TOP|–)\s+)*(?:` +
    [
      String.raw`(?:verlässt|verlassen)\b`,
      String.raw`(?:sich\s+)?(?:zu\s+[^.]{0,40})?(?:für\s+|als\s+)?befangen\b`,
      String.raw`sich\s+(?:[^.]|\.(?!\s+(?:R[HF]|Rats|Ober|Die|Der|Das|Es)\b)){0,240}?\bbefangen\b`,
      String.raw`sich\s+zu\s+(?:den\s+)?(?:TOP|Tagesordnungspunkt)\w*\s+\d`,
      String.raw`(?:an\s+TOP\s+\d+\s+)?aus\s+(?:Gründen\s+der\s+Befangenheit|beruflichen\s+Gründen)[^.]{0,120}\bnicht\b`,
      String.raw`Mitglied\s+des\s+Kreisvorstand|neues\s+(?:stellv\w*\.?\s+)?Mitglied\b`,
      String.raw`(?:begeben\s+sich\s+wegen\s+Befangenheit|kehrt\s+in\s+den\s+Kreis)\b`,
      String.raw`(?:wegen|aus|aufgrund)\s+(?:\w+\s+){0,3}Befangenheit[^.]{0,120}\bnicht\b`,
      String.raw`(?:an|bei)\s+(?:der\s+)?(?:\(?Beratung|Beschluss|Abstimmung)[^.]{0,280}\bnicht\s+teil`,
      String.raw`nicht\s+an\s+(?:der\s+)?(?:\(?Beratung|Beschluss|Abstimmung)`,
      String.raw`(?:sich\s+)?(?:für\s+\w+\s+)?entschuldigt\b`,
      String.raw`(?:wird|werden|wurden?)\s+(?:(?!nicht\b)[^.;:]){0,130}?(?:als\s+(?:stimmberechtigte|stellvertretende|beratende)\w*\s+|gewählt|benannt|bestellt|entsandt|berufen|vorgeschlagen)`,
      String.raw`als\s+(?:\w+\s+){0,2}(?:Mitglied(?:er)?|Stellvertret\w+|Delegierte\w*|Gast\w*|Beisitzer\w*|Abgeordnete)\b`,
      String.raw`als\s+(?:\d\.\s+)?(?:\w+\s+){0,2}Vorsitzende\w*\s+(?:vorgeschlagen|gewählt)\b`,
      String.raw`zu[mr]\s+(?:(?:\d\.|\w+)\s+){0,2}(?:Mitglied|Vorsitzende\w*|Stellvertret\w+)\b`,
      String.raw`(?:nach|bis)\s+(?:\d\d\.\d\d\.\d{4}|Mitte\s+\d{4})`,
      // signed an urgent decision, took the oath as a new committee member
      String.raw`gemäß\s+§\s*60\b`,
      String.raw`(?:als\s+Vertreter\s+[^.]{0,60})?erstmal(?:s|ig)\s+an\b|[^.]{0,60}entsprechend\s+dem\s+§\s*67\b`,
      String.raw`(?:wird\s+|zu\s+)verpflichte[tn]\b(?!\s+(?:die|den)\b)`,
      String.raw`angezeigt\b|Verabschiedung\b|reiht\s+sich\b`,
      String.raw`(?:und\s+\w+,\s+)?ob\s+sie\s+die\s+Wahl\b`,
      String.raw`(?:sich\s+bereit|(?:werden\s+)?gebeten),?\s+(?:bei\s+Bedarf\s+)?(?:zu|als)\s+Stimm(?:en)?zähler`,
    ].join('|') +
    ')',
)
// "OB A bittet RF B und RH C, als Stimmzähler zu fungieren"
// "Zum TOP 20 erklären sich RF A wegen ihrer Mitarbeit, RH B und RH C wegen … für befangen"
const BIASED_BEFORE = re(String.raw`\berklär(?:t|en)\s+sich\s+(?:[^.]|\bDr\.){0,160}$`)
const BIASED_AFTER = re(String.raw`^(?:[^.]|\bDr\.){0,220}?\bbefangen\b`)
// "verpflichtet den sachkundigen Bürger A", "der befangene RH A", "Außerdem fehlt RH A"
const DONE_TO_BEFORE = re(
  String.raw`(?:\bverpflichtet\s+(?:(?:den|die|stellvertretenden?|Herrn?|Frau)\s+)+|\bbefangene[nr]?\s+|\bfehl(?:t|en)\s+|\b(?:Sitz|Platz)\s+von\s+)$`,
)
const TELLER_BEFORE = re(String.raw`(?:\b(?:bittet|benennt|bestimmt|bestellt)\b[^.:]{0,70})$`)
const TELLER_AFTER = re(String.raw`^[^.:]{0,90}?\b(?:zu|als)\s+Stimm(?:en)?zähler`)

// Headings and phrases that open a list of people who don't speak. Everybody named after one belongs to the list
// until the text turns to something else.
const ROLL = re(
  [
    // elections and appointments
    String.raw`\bErsatzmitglied\w*|(?:[Ss]t(?:ell)?v\w*\.?\s+|[Nn]eue[sr]?\s+|[Bb]isherige[sr]?\s+|[Oo]rdentliche[sr]?\s+)*(?<!, beratendes )\bMitglied(?:ern?)?\b`,
    String.raw`\b(?:Persönlicher?\s+)?(?:Stellvertret(?:ern?|erin|erinnen|ung)|Vertret(?:ern?|erin|erinnen|ung))\b(?:\s*(?:/-?in|\*in))?|\bStellvertr\.`,
    String.raw`\bBeisitzer\w*|\bAmtsdauer\b|\bAmtszeit\b|\bGastdelegierte\w*|\bStimmberechtigte?\b|\bGäste\b`,
    String.raw`[Vv]orsitzende[rn]?\s+(?:alt|neu)\b|[Vv]orsitzende[rn]?\s*:|\d\.\s+stellv\w*\.?\s+Vorsitzende[rn]?\b|\bVors\.|\bberatender\s+Stimme\b`,
    String.raw`\b(?:benannt|bestellt|[Gg]ewählt|entsandt|berufen|[Vv]orgeschlagen|benennen)\b|\b(?:wählt|bestellt|entsendet|benennt|bestimmt|verpflichtet)\b`,
    String.raw`\b[Bb]eset(?:zung|zen)\b|\bUmbesetzung\w*|\bWahlvorschl[aä]g\w*|\bVorschl[aä]ge?\s+der\b|\bNachfolge\w*|\b[Aa]nstelle\b|\bStatt\b|\b[Bb]islang\b|\b[Bb]isherige[rns]?\b|\bGesellschafterversammlung\b`,
    String.raw`\bschl[äa]g(?:t|en)\b[^.]{0,140}?\bvor(?:\s*:|\s+zu\s+\d)`,
    // Stimmzähler, Befangenheit, absence, Entlastung of a board named one by one
    String.raw`\bStimm(?:en)?zähler\w*|\bBefangenheit(?:en)?\b|\b[Bb]efangen\b|\bEntschuldigt\b|\b[Ee]ntschuldigt\s+(?:sind|haben|fehlen)|\bEntschuldigungen\b|\bEntlastung erteilt\b|\bSparkassenorgane\b|\bDringlichkeitsentscheidung\b`,
  ].join('|'),
)
// speakers follow after all
const TALK = re(
  String.raw`Dis[kl]ussion\w*|Aussprache|Wortmeldung\w*|(?:Wort|Rede|Diskussions)beitr[äa]g\w*|\bRedner\w*|Es sprechen|beteilig\w+|Gegenrede|Berichterstatt\w*|Haushaltsrede\w*|Redezeit\w*|[Ff]ragen?\b|\bAnmerkung\w*|Protokollierung`,
)
// words that may stand between the names on such a list
const ROLL_WORDS = re(
  String.raw`\b(?:und|sowie|oder|für|der|die|das|des|dem|den|von|vom|im|in|zu|zum|zur|als|bis|ab|nach|mit|aus|an|am|auf|nun|nunmehr|unter|alt|neu|bisher|bislang|bisherige\w*|neue\w*|stell?v\w*|persönliche\w*|pers|ordentliche\w*|weitere\w*|folgende\w*|werden|wird|wurden?|sind|sich|haben|erklär\w*|angezeigt|mitgeteilt|gemeldet|benannt|bestellt|gewählt|berufen|bestimmt|entsandt|vorgeschlagen|vorsitzende\w*|stimmberechtigt\w*|beratende\w*|sachk\w*|voraussichtlich|beruflich\w*|vorsorglich|tätig|fehlen|Herrn?|Frau)\b`,
)
const WORD = re(String.raw`\b[a-zäöüß]{3,}\b`)
const ROLL_CHARS = 1500
const ROLL_LOOSE_WORDS = 6

/** whether text between a heading (or a name on the list) and the next name still belongs to the list */
const staysOnRoll = (gap: string): boolean =>
  gap.length <= ROLL_CHARS && !search(TALK, gap) && finditer(WORD, sub(ROLL_WORDS, ' ', gap)).length <= ROLL_LOOSE_WORDS

// "RH A und RF B (SPD) …": how the next name is joined to this one, once the Fraktion between them is skipped
const LINK = re(
  String.raw`^\s*(?:(?:Herrn?|Frau)\s+[\w.-]+\s*,?\s*)*(und|sowie|oder)?\s*(?:(?:die|der|den|Herrn?|Frau)\s+)?$`,
)
function link(seg: string, end: number, next: number): 'and' | 'comma' | null {
  const gap = seg.slice(end, next)
  if (gap.length > 60) return null
  const m = search(LINK, afterName(gap))
  if (!m) return null
  return m[1] ? 'and' : gap.includes(',') ? 'comma' : null
}

const SHORT = re(String.raw`\b(?:Dr|Nr|Prof|Techn|stellv|Stellv|\d+)\.`)
const unabbreviated = (s: string): string => sub(SHORT, ' ', s)
const SUGGESTS = re(String.raw`\bschl(?:ägt|agen)\b`)
const NEW_CLAUSE = re(String.raw`[.;:]|\bvor\b|^[^(]*\w{2}\)`)
const SUGGESTED = re(String.raw`^[^.;:]*?\bvor\b(?!\s*(?:,|\w+\s+\w+\s+zu\b))`)
// "RH A schlägt für die SPD-Fraktion RH B oder RF C als Mitglied vor.": everybody between verb and "vor" is
// proposed, except who stands right after the verb of a sentence that starts with something else
function suggested(seg: string, rs: Ref[], ends: number[], x: number): boolean {
  const pos = rs[x][0]
  const end = ends[x]
  const before = seg.slice(Math.max(0, pos - 200), pos)
  const verb = finditer(SUGGESTS, before).at(-1)
  if (!verb) return false
  const between = before.slice(verb.index + verb[0].length)
  if (search(NEW_CLAUSE, unabbreviated(between))) return false
  if (!search(SUGGESTED, unabbreviated(seg.slice(end, end + 160)))) return false
  if (between.trim()) return true
  const at = pos - before.length + verb.index
  return x > 0 && !afterName(seg.slice(ends[x - 1], at))
}

/** why a person named in the minutes is not counted as speaking there */
export type Silent = 'list' | 'office' | 'done' | 'roll' | 'proposed' | 'teller'

/** for every person in rs, sorted by position: why they don't speak in seg, or null if they do */
export function silent(seg: string, rs: Ref[]): (Silent | null)[] {
  const why = rs.map((): Silent | null => null)
  const heads = rs.map(() => false)
  let i = 0
  let prevhead = false
  while (i < rs.length) {
    let j = i
    while (j + 1 < rs.length && rs[j + 1][0] - rs[j][3] < 60 && fullmatch(LISTGAP, seg.slice(rs[j][3], rs[j + 1][0])))
      j++
    const proposed =
      search(PROPOSED, seg.slice(rs[j][3], rs[j][3] + 10)) &&
      search(PROPOSES, seg.slice(Math.max(0, rs[i][0] - 120), rs[i][0]))
    const head: boolean =
      !proposed && (speakerHead(seg, rs[i][0]) || (i > 0 && prevhead && rs[i][0] - rs[i - 1][3] < 80))
    if (head) heads.fill(true, i, j + 1)
    else if (j - i + 1 >= 3) why.fill('list', i, j + 1)
    else {
      for (let x = i; x <= j; x++) {
        const before = seg.slice(Math.max(0, rs[x][0] - 40), rs[x][0])
        const after = seg.slice(rs[x][3], rs[x][3] + 90)
        if (
          proposed ||
          search(NOSPEECH_BEFORE, before) ||
          search(NOSPEECH_AFTER, after) ||
          (search(ENUM_BEFORE, before) && search(ENUM_AFTER, after))
        )
          why[x] = proposed ? 'proposed' : 'office'
      }
    }
    prevhead = head
    i = j + 1
  }

  // what is said after the last of several people ("RF A, RH B und RH C nehmen … nicht teil") holds for all of them;
  // on a list of speakers only for the two joined by "und"
  const ends = rs.map((r, x) => nameEnd(seg, r, rs[x + 1]?.[0] ?? seg.length))
  const links = rs.map((_, x) => (x + 1 < rs.length ? link(seg, ends[x], rs[x + 1][0]) : null))
  const done = rs.map(([pos], x) => {
    const after = afterName(seg.slice(ends[x], ends[x] + 340))
    return !!(
      search(DONE_TO, after) ||
      search(DONE_TO, sub(COMPANY, '', after)) ||
      search(DONE_TO_BEFORE, seg.slice(Math.max(0, pos - 60), pos)) ||
      (search(BIASED_BEFORE, seg.slice(Math.max(0, pos - 200), pos)) && search(BIASED_AFTER, after))
    )
  })
  const says = rs.map(([pos], x) => speaks(seg, pos, ends[x]))
  for (let x = rs.length - 2; x >= 0; x--) {
    if (!links[x]) continue
    if (done[x + 1] && (links[x] === 'and' || !heads[x])) done[x] = true
    if (says[x + 1] && !done[x]) says[x] = true
  }

  // "Daraufhin bitten RH A und RF B um …"
  for (let x = 1; x < rs.length; x++) if (links[x - 1] === 'and' && says[x - 1] && !done[x]) says[x] = true

  // end of the last name on a list of people who don't speak
  let roll = -1
  for (const [x, [pos]] of rs.entries()) {
    const from = Math.max(0, roll, pos - ROLL_CHARS)
    const mark = finditer(ROLL, seg.slice(from, pos)).at(-1)
    const start = mark ? from + mark.index + mark[0].length : roll
    const onRoll = !says[x] && start >= 0 && staysOnRoll(seg.slice(start, pos))
    if (done[x]) why[x] ??= 'done'
    else if (onRoll) why[x] ??= 'roll'
    else if (suggested(seg, rs, ends, x)) why[x] ??= 'proposed'
    else if (search(TELLER_BEFORE, seg.slice(0, pos)) && search(TELLER_AFTER, seg.slice(ends[x], ends[x] + 160)))
      why[x] ??= 'teller'
    roll = onRoll ? ends[x] : -1
  }
  return why
}

// "An der Diskussion beteiligen sich BM A, sB'in B und Herr Dr. C", "Es folgen Wortmeldungen von Herrn A, Ratsherrn B und
// Frau C.", "Bei der Diskussion, an der sich die Ratsherren A, Dr. B und C beteiligen": sentences naming speakers, some
// without a title the Resolver knows
const IN_SENTENCE = String.raw`(?:\b(?:Dr|Prof|Ltd|Techn|Beig|stellv|Rh|Rf|Bgm)\.|[^.])`
const SPEAKER_LIST = re(
  String.raw`(?:\b(?:Wortmeldung(?:en)?|(?:Wort|Rede)beitr[aä]ge?)\s+(?:von|durch)|\b(?:Diskussion|Aussprache)\s+beteilig(?:en|ten)\s+sich)\s+(${IN_SENTENCE}{3,400})|\b(?:Diskussion|Aussprache),?\s+an\s+der\s+sich\s+(${IN_SENTENCE}{3,400}?)\s+beteilig`,
)
const LISTED = re(String.raw`(?:\b(?:Herrn?|Frau)\s+)?(?:\bDr\.\s+)?\b[A-ZÄÖÜ][\wäöüßé-]+`)
const CIVIL = re(String.raw`^(?:Herrn?|Frau)\s`)
// minutes misspell names: "Grimpel-Christen" for Grimpe-Christen
const SAME_NAME = 0.9

/** where seg names k (first and last name) on a list of speakers by last name, or -1 */
function listedSpeaker(seg: string, k: string): number {
  const last = split(k).at(-1) ?? k
  for (const m of finditer(SPEAKER_LIST, seg)) {
    const list = m[1] ?? m[2]
    const from = m.index + m[0].indexOf(list)
    for (const n of finditer(LISTED, list)) {
      // "Herr A" may be somebody of the same name from the administration
      if (!search(CIVIL, n[0]) && ratio(split(n[0]).at(-1) ?? '', last) >= SAME_NAME) return from + n.index
    }
  }
  return -1
}

/**
 * the people among refList who speak in seg, sorted by position; those only proposed, elected, named or listed are left
 * out, unless seg also names them on a list of speakers
 */
export function speaking(seg: string, refList: Ref[]): Ref[] {
  const rs = [...refList].sort((a, b) => a[0] - b[0])
  const why = silent(seg, rs)
  const out = rs.filter((_, x) => !why[x])
  const speak = new Set(out.map(r => r[1]))
  for (const [x, [, k, stated]] of rs.entries()) {
    if (!k || speak.has(k) || why[x] !== 'done') continue
    const at = listedSpeaker(seg, k)
    if (at < 0) continue
    speak.add(k)
    out.push([at, k, stated, at])
  }
  return out.sort((a, b) => a[0] - b[0])
}
