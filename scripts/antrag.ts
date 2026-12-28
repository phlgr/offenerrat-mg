import { re, search, sub } from './lib/py.ts'

export type AgendaAntrag = {
  index: number
  length: number
  /** the antragstellende Fraktionen */
  by: string
  /** "20.11.2026" */
  date: string
  /** whether the title gives the date the usual way: "vom 20.11.2026" */
  usual: boolean
  /** whether the title gives no usable year, so it comes from the session */
  yearInferred: boolean
}

const ANTRAG = String.raw`(?:Fraktions)?[Aa]ntrag (?:der|des|von) `
const USUAL = re(String.raw`${ANTRAG}([^;:]{3,90}?) vom (\d\d?\.\d\d?\.\d{4})`)
// Without "vom" and a full year, a date may as well belong to what the Antrag is about ("Antrag der CDU zum Fest am
// 3.10.2026"), so nothing between the Fraktionen and the date may start a subject or be another date.
const SUBJECT = String.raw` (?:zur?|zum|für|über|auf|betreffend|bezüglich|wegen|gegen|mit) `
// "Beschlussvorlage zum Antrag der Grünen vom 15.11." is the Verwaltung's paper on an Antrag, with a result of its own.
const NOT_ABOUT = '(?<!zum (?:gemeinsamen )?(?:Fraktions)?)'
const UNUSUAL = re(
  String.raw`${NOT_ABOUT}${ANTRAG}((?:(?!${SUBJECT}|\d\.\d)[^;:]){3,90}?)(?: ?vom| v\.| von| am)? (\d\d?)\.(\d\d?)\.(?:[ .]?(\d+))?(?![\d.])(?! ?(?:-|–|bis|und) ?\d)`,
)

const pad = (n: number): string => String(n).padStart(2, '0')

/** The year of a date the city wrote without a usable one: the latest that puts it on or before the session. */
function inferYear(day: number, month: number, session: string): number {
  const year = Number(session.slice(0, 4))
  return `${year}-${pad(month)}-${pad(day)}` <= session ? year : year - 1
}

/**
 * Finds the Antrag in an agenda title. The city mostly writes "Antrag der … vom 20.11.2026", but also "vom 20.11.26",
 * "v. 20.11.2026", "am 20.11.2026", "vom 20.11." or just "20.11.2026". `session` is the date of the session
 * (2026-12-16); it gives the year where the title has none, or a mistyped one ("vom 20.08.215").
 */
export function agendaAntrag(title: string, session: string): AgendaAntrag | null {
  const usual = search(USUAL, title)
  if (usual)
    return {
      index: usual.index,
      length: usual[0].length,
      by: usual[1],
      date: usual[2],
      usual: true,
      yearInferred: false,
    }
  const m = search(UNUSUAL, title)
  if (!m) return null
  const [day, month] = [Number(m[2]), Number(m[3])]
  if (day < 1 || day > 31 || month < 1 || month > 12) return null
  const written = m[4] ?? ''
  const yearInferred = written.length !== 4 && written.length !== 2
  const year = yearInferred ? inferYear(day, month, session) : Number(written.length === 2 ? `20${written}` : written)
  return {
    index: m.index,
    length: m[0].length,
    // PR in build.ts doesn't know "Die PIRATEN-PARTEI"
    by: m[1].replace('PIRATEN', 'Piraten'),
    date: `${pad(day)}.${pad(month)}.${year}`,
    usual: false,
    yearInferred,
  }
}

// "…; hier: Mündlicher [Antrag der …]", "… hier. Ergänzungs[antrag der …]": what is left of the Antrag's name
const CUT = re(
  String.raw`(?:^|[\s;,:–-]+)(?:(?:hier|Hier|HIER)\s*[:.]?\s*(?:(?:[Gg]emeinsam|[Mm]ündlich|[Ii]nterfraktionell)er|Ergänzungs|Änderungs)?|(?:[Gg]emeinsam|[Mm]ündlich)er|[\s;,:–-]+)\s*$`,
)
/** An agenda title without the remains of the Antrag's name at its end; empty if there is nothing else. */
export const trimTitle = (title: string): string => sub(CUT, '', title).trim()
