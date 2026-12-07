import { useEffect, useState } from 'react'
import { PARTIES, PARTY_SLUGS, TOPICS, WP_LABEL, YEARS, members, partyColor, people, sessions } from './data'
import { MemberPage } from './pages/MemberPage'
import { PartyPage } from './pages/PartyPage'
import { MembersIndex } from './pages/MembersIndex'
import { memberHref } from './ui'
import { useFiltered, type Filters } from './filters'
import { FilterBar } from './components/FilterBar'
import { Disruptions, Durations, MemberTable, MotionSuccess, SpeechTimeline, TopicProfile, VoteOutcomes } from './components/Charts'

const initial: Filters = { wps: [], from: YEARS[0], to: YEARS[YEARS.length - 1], parties: [], member: null, topic: null }
const nf = new Intl.NumberFormat('de-DE')

function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => { setHash(location.hash); window.scrollTo(0, 0) }
    addEventListener('hashchange', on); return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
}

export default function App() {
  // dashboard filters live here so they survive a visit to a profile page
  const [f, setF] = useState<Filters>(initial)
  const [section, id] = useRoute()
  const person = section === 'mitglied' ? people.find(p => p.slug === id) : undefined
  const party = section === 'fraktion' ? PARTY_SLUGS.indexOf(id) : -1
  const page = person ? 'person' : party >= 0 ? 'party' : section === 'mitglieder' ? 'index' : section === '' || section === undefined ? 'home' : 'missing'
  useEffect(() => {
    document.title = person ? `${person.name} · Ratsmonitor MG` : party >= 0 ? `${PARTIES[party]} · Ratsmonitor MG` : 'Ratsmonitor Mönchengladbach'
  }, [person, party])

  return (
    <div className="app">
      <nav className="topnav">
        <a href="#/" className="brand">Ratsmonitor Mönchengladbach</a>
        <a href="#/" aria-current={page === 'home' ? 'page' : undefined}>Übersicht</a>
        <a href="#/mitglieder" aria-current={page === 'index' || page === 'person' || page === 'party' ? 'page' : undefined}>Mitglieder &amp; Fraktionen</a>
      </nav>
      {page === 'home' && <Dashboard f={f} setF={setF} />}
      {page === 'index' && <MembersIndex />}
      {page === 'person' && <MemberPage key={person!.slug} person={person!} />}
      {page === 'party' && <PartyPage key={party} p={party} />}
      {page === 'missing' && <div className="card"><h2>Seite nicht gefunden</h2><p className="note">Diese Person oder Fraktion gibt es in den Daten nicht. <a href="#/mitglieder">Zur Übersicht aller Mitglieder</a></p></div>}
    </div>
  )
}

function Dashboard({ f, setF }: { f: Filters; setF: (f: Filters) => void }) {
  const set = (n: Filters) => setF(n.from > n.to ? { ...n, to: n.from } : n)
  const d = useFiltered(f)

  const durs = d.ses.filter(s => s.dur).map(s => s.dur!)
  const avgDur = durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : 0
  const decided = d.vo.filter(v => v[1] <= 2)
  const unanimous = decided.length ? decided.filter(v => v[1] === 0).length / decided.length : 0

  const active = [
    f.wps.length ? 'WP ' + f.wps.map(w => WP_LABEL[w]).join(', ') : null,
    f.from !== initial.from || f.to !== initial.to ? `${f.from}–${f.to}` : null,
    f.parties.length ? f.parties.map(p => PARTIES[p]).join(', ') : null,
    f.member !== null ? members[f.member].name : null,
    f.topic !== null ? TOPICS[f.topic] : null,
  ].filter(Boolean)

  return (
    <>
      <header>
        <h1>Ratsmonitor Mönchengladbach</h1>
        <p>{sessions.length} Ratssitzungen von 2003 bis 2026, ausgewertet aus den öffentlichen Niederschriften. {active.length ? <>Auswahl: <b>{active.join(' · ')}</b></> : 'Alle Daten.'}</p>
      </header>
      <FilterBar f={f} set={set} reset={() => setF(initial)} />

      {f.member !== null && (
        <div className="card profile">
          <span className="pchip"><i style={{ background: partyColor(members[f.member].party), width: 12, height: 12 }} /></span>
          <h3>{members[f.member].name}</h3>
          <span className="note">{PARTIES[members[f.member].party]} · {nf.format(d.sp.length)} Wortmeldungen · {d.di.length} Störfeuer-Ereignisse · Anträge unten = Anträge der eigenen Fraktion</span>
          <a href={memberHref(f.member)}>Profilseite öffnen →</a>
        </div>
      )}

      <div className="kpis">
        <div className="kpi"><b>{nf.format(d.ses.length)}</b><span>Sitzungen</span></div>
        <div className="kpi"><b>{nf.format(d.sp.length)}</b><span>Wortmeldungen</span></div>
        <div className="kpi"><b>{nf.format(d.mo.length)}</b><span>Fraktionsanträge</span></div>
        <div className="kpi"><b>{nf.format(d.vo.length)}</b><span>Abstimmungsergebnisse</span></div>
        <div className="kpi"><b>{Math.round(unanimous * 100)} %</b><span>einstimmig (von entschiedenen)</span></div>
        <div className="kpi"><b>{Math.floor(avgDur / 60)} h {Math.round(avgDur % 60)} min</b><span>⌀ Sitzungsdauer</span></div>
      </div>

      <div className="grid">
        <TopicProfile d={d} f={f} set={set} />
        <Disruptions d={d} f={f} set={set} />
      </div>
      <div className="grid">
        <SpeechTimeline d={d} />
        <MemberTable d={d} f={f} set={set} />
      </div>
      <div className="grid">
        <MotionSuccess d={d} />
        <VoteOutcomes d={d} />
      </div>
      <div className="grid">
        <Durations d={d} />
        <div className="card">
          <h2>Methodik</h2>
          <p className="note">
            Quelle: öffentliche Niederschriften des Rats im Ratsinformationssystem Mönchengladbach (136 von 152 Sitzungen haben ein öffentliches Protokoll).
            Alle Werte wurden automatisch per Textmuster extrahiert und sind Näherungen.
            <b> Wortmeldung</b> = ein Mitglied wird bei einem Beratungspunkt als Redner genannt (einzeln, z.&nbsp;B. „RH X erklärt …“, oder in der Liste der Diskussionsteilnehmer). Anwesenheits-, Besetzungs- und Wahllisten zählen nicht.
            <b> Themen</b> werden über Stichwörter im Titel und Text des Beratungspunkts zugeordnet.
            <b> Erfolgsquote</b> = Anteil angenommener Anträge, soweit ein Abstimmungsergebnis zugeordnet werden konnte.
            <b> Fraktion</b> = die im Protokoll neben dem Namen genannte Fraktion, sonst die der Person in derselben (oder nächstgelegenen) Wahlperiode; „Andere“ fasst Fraktionslose und Kleingruppen wie ALFA oder Bündnis Deutschland zusammen.
            Ältere Protokolle (vor etwa 2009) nennen Redner seltener, daher sind frühe Jahre unterrepräsentiert.
            Die Filter für Fraktion und Mitglied wirken auf Wortmeldungen, Anträge und Störfeuer; Sitzungen, Abstimmungsergebnisse und Sitzungsdauer werden nur auf die Wahlperioden eingeschränkt, in denen Fraktion bzw. Mitglied im Rat saßen. Konstituierende Sitzungen (2004, 2009, 2014, 2025) haben viele Wahl-Tagesordnungspunkte mit jeweils eigener Rednerliste und fallen daher bei den Wortmeldungen auf.
          </p>
        </div>
      </div>
    </>
  )
}
