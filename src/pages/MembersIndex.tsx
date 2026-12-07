import { useMemo, useState } from 'react'
import { MAIN_PARTIES, PARTIES, TOPICS, members, partyColor, people, personOf, speech } from '../data'
import { focusTopic, nf, spanLabel, topicCounts, yearSpan } from '../stats'
import { PartyChip } from '../components/Shared'
import { memberHref, partyHref } from '../ui'

const rows = (() => {
  const all = topicCounts(speech)
  const by = people.map(() => [] as typeof speech)
  for (const r of speech) by[personOf[r[1]]].push(r)
  return people.map((p, i) => {
    const sp = by[i]
    const n = (id: number) => sp.filter(r => r[1] === id).length
    const ids = [...p.ids].sort((a, b) => n(b) - n(a))
    return { p, ids, n: sp.length, span: yearSpan(sp.map(r => r[0])), focus: focusTopic(topicCounts(sp), all) }
  }).filter(r => r.n > 0).sort((a, b) => b.n - a.n)
})()
const partyTotals = PARTIES.map((_, p) => ({
  n: speech.filter(r => members[r[1]].party === p).length,
  people: rows.filter(r => r.ids.some(id => members[id].party === p)).length,
}))

export function MembersIndex() {
  const [q, setQ] = useState('')
  const [party, setParty] = useState<number | null>(null)
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter(r => (!needle || r.p.name.toLowerCase().includes(needle))
      && (party === null || r.ids.some(id => members[id].party === party)))
  }, [q, party])

  return (
    <>
      <div className="card">
        <h2>Fraktionen</h2>
        <p className="sub">Profilseite mit Themen, Mitgliedern, Anträgen und Kooperationen</p>
        <div className="partygrid">
          {PARTIES.map((name, p) => partyTotals[p].n > 0 && (
            <a key={p} className="partycard" href={partyHref(p)} style={{ borderLeftColor: partyColor(p) }}>
              <b>{name}</b>
              <span className="note">{nf.format(partyTotals[p].people)} Mitglieder · {nf.format(partyTotals[p].n)} Wortmeldungen</span>
            </a>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Ratsmitglieder</h2>
        <p className="sub">{rows.length} Personen mit mindestens einer Wortmeldung, 2003–2026. Schwerpunkt = im Vergleich zum Rat überdurchschnittlich häufiges Thema</p>
        <div className="filters inline">
          <input type="search" placeholder="Name suchen …" value={q} onChange={e => setQ(e.target.value)} aria-label="Name suchen" />
          <div className="chips">
            <button className="chip" aria-pressed={party === null} onClick={() => setParty(null)}>Alle</button>
            {MAIN_PARTIES.map(p => (
              <button key={p} className="chip" aria-pressed={party === p} onClick={() => setParty(party === p ? null : p)}>
                <i style={{ background: partyColor(p) }} />{PARTIES[p]}
              </button>
            ))}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Name</th><th>Fraktion</th><th className="num">Wortmeldungen</th><th>Schwerpunkt</th><th>aktiv</th></tr></thead>
            <tbody>{list.map(r => (
              <tr key={r.p.slug}>
                <td><a href={memberHref(r.ids[0])}>{r.p.name}</a></td>
                <td><div className="tags">{r.ids.map(id => <PartyChip key={id} p={members[id].party} />)}</div></td>
                <td className="num">{nf.format(r.n)}</td>
                <td className="note">{r.focus === null ? '–' : TOPICS[r.focus]}</td>
                <td className="note">{spanLabel(r.span)}</td>
              </tr>
            ))}</tbody>
          </table>
          {list.length === 0 && <p className="note">Keine Treffer.</p>}
        </div>
      </div>
    </>
  )
}
