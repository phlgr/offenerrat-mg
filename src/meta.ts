import { PARTIES, members, partyWps, sessions, speech, type Person } from './data'
import { nf } from './stats'

export const SITE = 'Offener Rat Mönchengladbach'
const years = (rows: typeof speech) => {
  const ys = rows.map(r => sessions[r[0]].year)
  return ys.length ? (Math.min(...ys) === Math.max(...ys) ? `${ys[0]}` : `${Math.min(...ys)}–${Math.max(...ys)}`) : ''
}

// absolute URL of the deployed site, set by the Pages workflow; previews need an absolute image URL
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
      `${person.name} (${parties}), Ratsmitglied der Stadt Mönchengladbach ohne Wortmeldung in den öffentlichen Niederschriften von Rat und Ausschüssen.`,
    )
  return meta(
    `${person.name} · ${SITE}`,
    `${person.name} (${parties}${members[person.ids[0]].sb ? ', sachkundige Bürger*in' : ''}) in Rat und Ausschüssen der Stadt Mönchengladbach: ${nf.format(rows.length)} Wortmeldungen ${years(rows)}, Gremien, Themen, Störfeuer und ähnliche Profile – ausgewertet aus den öffentlichen Niederschriften.`,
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
