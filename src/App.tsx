import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, Landmark, Monitor, Moon, Sun, X } from 'lucide-react'
import { PARTIES, PARTY_SLUGS, TOPICS, WP_LABEL, YEARS, members, people, sessions } from '@/data'
import { MemberPage } from '@/pages/MemberPage'
import { PartyPage } from '@/pages/PartyPage'
import { MembersIndex } from '@/pages/MembersIndex'
import { memberHref } from '@/ui'
import { useFiltered, type Filters } from '@/filters'
import { useTheme, type Theme } from '@/hooks/theme'
import { nf } from '@/stats'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { FilterBar } from '@/components/FilterBar'
import { Grid, Kpis, MemberLink, Note, Section } from '@/components/Shared'
import { Disruptions, Durations, MemberTable, MotionSuccess, SpeechTimeline, TopicProfile, VoteOutcomes } from '@/components/Charts'

const initial: Filters = { wps: [], from: YEARS[0], to: YEARS[YEARS.length - 1], parties: [], member: null, topics: [] }

function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => { setHash(location.hash); window.scrollTo(0, 0) }
    addEventListener('hashchange', on); return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
}

const THEME_NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }
const THEME_LABEL: Record<Theme, string> = { system: 'Design: System', light: 'Design: Hell', dark: 'Design: Dunkel' }

function ThemeToggle() {
  const [theme, setTheme] = useTheme()
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor
  return (
    <Button variant="ghost" size="icon-sm" onClick={() => setTheme(THEME_NEXT[theme])} title={THEME_LABEL[theme]} aria-label={THEME_LABEL[theme]}>
      <Icon />
    </Button>
  )
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm" className={cn('text-muted-foreground', active && 'bg-muted text-foreground')}>
      <a href={href} aria-current={active ? 'page' : undefined}>{children}</a>
    </Button>
  )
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
    <div className="min-h-svh">
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <nav className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
          <a href="#/" className="mr-auto flex items-center gap-2 font-semibold tracking-tight">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"><Landmark className="size-4" /></span>
            <span className="hidden sm:inline">Ratsmonitor Mönchengladbach</span>
            <span className="sm:hidden">Ratsmonitor MG</span>
          </a>
          <NavLink href="#/" active={page === 'home'}>Übersicht</NavLink>
          <NavLink href="#/mitglieder" active={page === 'index' || page === 'person' || page === 'party'}>
            <span className="hidden sm:inline">Mitglieder &amp; Fraktionen</span><span className="sm:hidden">Mitglieder</span>
          </NavLink>
          <ThemeToggle />
        </nav>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-6 pb-16">
        {page === 'home' && <Dashboard f={f} setF={setF} />}
        {page === 'index' && <MembersIndex />}
        {page === 'person' && <MemberPage key={person!.slug} person={person!} />}
        {page === 'party' && <PartyPage key={party} p={party} />}
        {page === 'missing' && (
          <Section title="Seite nicht gefunden">
            <Note>Diese Person oder Fraktion gibt es in den Daten nicht. <a className="font-medium text-foreground underline underline-offset-4" href="#/mitglieder">Zur Übersicht aller Mitglieder</a></Note>
          </Section>
        )}
      </main>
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

  // active filters as removable badges
  const active: [string, Filters][] = [
    ...f.wps.map(w => [`WP ${WP_LABEL[w]}`, { ...f, wps: f.wps.filter(x => x !== w) }] as [string, Filters]),
    ...(f.from !== initial.from || f.to !== initial.to ? [[`${f.from}–${f.to}`, { ...f, from: initial.from, to: initial.to }] as [string, Filters]] : []),
    ...f.parties.map(p => [PARTIES[p], { ...f, parties: f.parties.filter(x => x !== p) }] as [string, Filters]),
    ...(f.member !== null ? [[members[f.member].name, { ...f, member: null }] as [string, Filters]] : []),
    ...f.topics.map(t => [TOPICS[t], { ...f, topics: f.topics.filter(x => x !== t) }] as [string, Filters]),
  ]

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Übersicht</h1>
        <p className="text-sm text-muted-foreground">{sessions.length} Ratssitzungen von 2003 bis 2026, ausgewertet aus den öffentlichen Niederschriften.</p>
      </div>
      <FilterBar f={f} set={set} reset={() => setF(initial)} dirty={active.length > 0} />
      {active.length > 0 && (
        <div className="-mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Auswahl:
          {active.map(([l, next]) => (
            <Badge key={l} variant="secondary" asChild className="pr-1">
              <button onClick={() => set(next)} aria-label={`${l} entfernen`}>{l}<X /></button>
            </Badge>
          ))}
        </div>
      )}

      {f.member !== null && (
        <Card size="sm">
          <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-base"><MemberLink m={f.member} /></span>
            <span className="text-xs text-muted-foreground">{nf.format(d.sp.length)} Wortmeldungen · {d.di.length} Störfeuer-Ereignisse · Anträge unten = Anträge der eigenen Fraktion</span>
            <Button asChild size="sm" variant="outline" className="ml-auto"><a href={memberHref(f.member)}>Profilseite öffnen<ArrowRight /></a></Button>
          </CardContent>
        </Card>
      )}

      <Kpis items={[
        [nf.format(d.ses.length), 'Sitzungen'],
        [nf.format(d.sp.length), 'Wortmeldungen'],
        [nf.format(d.mo.length), 'Fraktionsanträge'],
        [nf.format(d.vo.length), 'Abstimmungsergebnisse'],
        [`${Math.round(unanimous * 100)} %`, 'einstimmig (von entschiedenen)'],
        [`${Math.floor(avgDur / 60)} h ${Math.round(avgDur % 60)} min`, '⌀ Sitzungsdauer'],
      ]} />

      <Grid>
        <TopicProfile d={d} f={f} set={set} />
        <Disruptions d={d} f={f} set={set} />
      </Grid>
      <Grid>
        <SpeechTimeline d={d} />
        <MemberTable d={d} f={f} set={set} />
      </Grid>
      <Grid>
        <MotionSuccess d={d} />
        <VoteOutcomes d={d} />
      </Grid>
      <Grid>
        <Durations d={d} />
        <Section title="Methodik">
          <div className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
            <p>Quelle: öffentliche Niederschriften des Rats im Ratsinformationssystem Mönchengladbach (136 von 152 Sitzungen haben ein öffentliches Protokoll). Alle Werte wurden automatisch per Textmuster extrahiert und sind Näherungen.</p>
            <p><b className="text-foreground">Wortmeldung</b> = ein Mitglied wird bei einem Beratungspunkt als Redner genannt (einzeln, z.&nbsp;B. „RH X erklärt …“, oder in der Liste der Diskussionsteilnehmer). Anwesenheits-, Besetzungs- und Wahllisten zählen nicht.</p>
            <p><b className="text-foreground">Themen</b> werden über Stichwörter im Titel und Text des Beratungspunkts zugeordnet. <b className="text-foreground">Erfolgsquote</b> = Anteil angenommener Anträge, soweit ein Abstimmungsergebnis zugeordnet werden konnte.</p>
            <p><b className="text-foreground">Fraktion</b> = die im Protokoll neben dem Namen genannte Fraktion, sonst die der Person in derselben (oder nächstgelegenen) Wahlperiode; „Andere“ fasst Fraktionslose und Kleingruppen wie ALFA oder Bündnis Deutschland zusammen.</p>
            <p>Ältere Protokolle (vor etwa 2009) nennen Redner seltener, daher sind frühe Jahre unterrepräsentiert. Die Filter für Fraktion und Mitglied wirken auf Wortmeldungen, Anträge und Störfeuer; Sitzungen, Abstimmungsergebnisse und Sitzungsdauer werden nur auf die Wahlperioden eingeschränkt, in denen Fraktion bzw. Mitglied im Rat saßen. Konstituierende Sitzungen (2004, 2009, 2014, 2025) haben viele Wahl-Tagesordnungspunkte mit jeweils eigener Rednerliste und fallen daher bei den Wortmeldungen auf.</p>
          </div>
        </Section>
      </Grid>
    </>
  )
}
