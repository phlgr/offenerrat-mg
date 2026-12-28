import { PARTIES, members, partyWps, sessions, speech, type Person } from './data'
import { nf, spanLabel, yearSpan } from './stats'

export const SITE = 'Offener Rat Mönchengladbach'

// previews need an absolute image URL
const SITE_URL: string | undefined = import.meta.env.VITE_SITE_URL
const image = SITE_URL
  ? [
      { property: 'og:image', content: new URL('og.png', SITE_URL).href },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'Wortmeldungen je Jahr und Fraktion im Rat Mönchengladbach seit 2003' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ]
  : []

export function meta(title: string, description: string) {
  return [
    { title },
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE },
    ...image,
  ]
}

/** for council members without a recorded speech: what the pipeline doesn't read, they may have said there */
export const noSpeechNote = (name: string, wps: string[]) =>
  `In den ausgewerteten Teilen der Niederschriften von Rat und Ausschüssen ist keine Wortmeldung von ${name} erfasst. Das heißt nicht, dass ${name} nie gesprochen hat: Was nach der letzten Abstimmung einer Sitzung protokolliert ist, etwa Anfragen und Mitteilungen, und Sitzungen ohne Abstimmung werden nicht ausgewertet. Als Ratsmitglied steht ${name} auf den Anwesenheitslisten der Ratssitzungen in Wahlperiode ${wps.join(', ')}.`

export function memberMeta(person: Person) {
  const rows = speech.filter(r => person.ids.includes(r[1]))
  const order = [
    ...new Set(
      rows
        .slice()
        .sort((a, b) => sessions[a[0]].date.localeCompare(sessions[b[0]].date))
        .map(r => members[r[1]].party),
    ),
  ]
  const parties = (order.length ? order : person.ids.map(id => members[id].party)).map(p => PARTIES[p]).join(' → ')
  if (!rows.length)
    return meta(
      `${person.name} · ${SITE}`,
      `${person.name} (${parties}), Ratsmitglied der Stadt Mönchengladbach ohne erfasste Wortmeldung in den öffentlichen Niederschriften von Rat und Ausschüssen.`,
    )
  return meta(
    `${person.name} · ${SITE}`,
    `${person.name} (${parties}${members[person.ids[0]].sb ? ', sachkundige Bürger*in' : ''}) in Rat und Ausschüssen der Stadt Mönchengladbach: ${nf.format(rows.length)} Wortmeldungen ${spanLabel(yearSpan(rows.map(r => r[0])))}, Gremien, Themen, Störfeuer und ähnliche Profile, ausgewertet aus den öffentlichen Niederschriften.`,
  )
}

export function partyMeta(p: number) {
  const rows = speech.filter(r => members[r[1]].party === p)
  const wps = [...partyWps[p]].join(', ')
  return meta(
    `${PARTIES[p]} · ${SITE}`,
    `Fraktion ${PARTIES[p]} in Rat und Ausschüssen der Stadt Mönchengladbach (Wahlperiode ${wps}): ${nf.format(rows.length)} Wortmeldungen, Themen, Mitglieder, Anträge und gemeinsame Anträge mit anderen Fraktionen.`,
  )
}
