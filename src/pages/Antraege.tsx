import { useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'

import { ActiveFilters, FilterBar } from '@/components/FilterBar'
import { Dot, Kpis, MemberLink, Note, PartyChip, Section, Segmented, SourceLink } from '@/components/Shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  OUTCOMES,
  OUTCOME_GROUP_COLOR,
  TOPICS,
  gremiumOf,
  members,
  motionBy,
  motions,
  outcomeGroup,
  sessions,
  type OutcomeGroup,
} from '@/data'
import antraege from '@/data/antraege.json'
import { activeFilters, initialFilters, useFiltered } from '@/filters'
import { useDashboardFilters } from '@/hooks/dashboard'
import { useUrlSearch } from '@/hooks/hydrated'
import { cn } from '@/lib/utils'
import { fmtDate, fmtPct, nf } from '@/stats'

export type AntraegeSearch = { suche?: string; ergebnis?: string }

// official title, page in the minutes and RIS Vorlage of each Fraktionsantrag, in the order of `motions`
const TITLES = antraege.title
const PAGES = antraege.page
const VORLAGEN = antraege.vorlage
const KVONR = antraege.kvonr
const vorlageUrl = (kvonr: number) =>
  `https://ris-moenchengladbach.itk-rheinland.de/sessionnetmglbi/vo0050.asp?__kvonr=${kvonr}`
const INDEX = new Map(motions.map((m, i) => [m, i]))

type Result = 'alle' | 'angenommen' | 'abgelehnt' | 'offen'
const RESULTS: Record<Exclude<Result, 'alle'>, OutcomeGroup> = {
  angenommen: 'angenommen',
  abgelehnt: 'abgelehnt',
  offen: 'ohne Entscheidung',
}
const PAGE_SIZE = 50

// search ignores case and accents: "grun" finds "Grünfläche"
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const DATE_DESC = [...motions].sort((a, b) => sessions[b[0]].date.localeCompare(sessions[a[0]].date))
const HAYSTACK = new Map(
  motions.map((m, i) => [
    m,
    fold(
      `${TITLES[i] ?? ''} ${TOPICS[m[2]]} ${gremiumOf(m[0])} ${OUTCOMES[m[3]]} ${VORLAGEN[i] ?? ''} ${motionBy[i] < 0 ? '' : members[motionBy[i]].name}`,
    ),
  ]),
)

export function Antraege() {
  const [f, set] = useDashboardFilters()
  const search = useUrlSearch('/antraege')
  const navigate = useNavigate({ from: '/antraege' })
  const update = (next: AntraegeSearch) =>
    void navigate({ search: prev => ({ ...prev, ...next }), replace: true, resetScroll: false })
  const [typed, setTyped] = useState<string | null>(null)
  const q = typed ?? search.suche ?? ''
  const result: Result = (Object.keys(RESULTS) as Result[]).find(r => r === search.ergebnis) ?? 'alle'

  // the gender filter is about who speaks; a Fraktionsantrag has no speaker, so it doesn't apply here
  const filters = useMemo(() => ({ ...f, gender: null }), [f])
  const active = activeFilters(filters)
  const deferred = useDeferredValue(filters)
  const d = useFiltered(deferred)
  const needle = useDeferredValue(fold(q.trim()))
  const stale = deferred !== filters || needle !== fold(q.trim())

  const inSelection = useMemo(() => {
    const keep = new Set(d.mo)
    return DATE_DESC.filter(m => keep.has(m))
  }, [d.mo])
  const rows = useMemo(
    () =>
      inSelection.filter(
        m =>
          (result === 'alle' || outcomeGroup(m[3]) === RESULTS[result]) &&
          (!needle || needle.split(/\s+/).every(w => HAYSTACK.get(m)!.includes(w))),
      ),
    [inSelection, result, needle],
  )

  const count = (g: OutcomeGroup) => inSelection.filter(m => outcomeGroup(m[3]) === g).length
  const adopted = count('angenommen')
  const rejected = count('abgelehnt')
  const joint = inSelection.filter(m => m[1].length > 1).length

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Anträge</h1>
        <p className="text-sm text-muted-foreground">
          {nf.format(motions.length)} Fraktionsanträge in Rat und Ausschüssen seit 2003, mit amtlichem Titel, Ergebnis
          und Vorlage im Ratsinformationssystem.
        </p>
      </div>
      <FilterBar f={filters} set={set} reset={() => set(initialFilters)} count={active.length} gender={false} />
      <ActiveFilters active={active} set={set} />

      <div
        aria-busy={stale}
        className={cn('flex flex-col gap-4 transition-opacity duration-200', stale && 'opacity-60')}
      >
        <Kpis
          items={[
            [nf.format(inSelection.length), 'Anträge'],
            [nf.format(adopted), 'angenommen'],
            [adopted + rejected ? fmtPct(adopted / (adopted + rejected)) : '–', 'angenommen (von entschiedenen)'],
            [nf.format(joint), 'gemeinsame Anträge mehrerer Fraktionen'],
          ]}
        />

        <Section
          title="Alle Anträge"
          description="Neueste zuerst. Titel und Ergebnis stammen in der Regel aus der Tagesordnung im Ratsinformationssystem. Hält die Niederschrift eine Abstimmung über den Antrag fest oder fehlt das Ergebnis in der Tagesordnung, gilt die Niederschrift; ist auch dort keines zu finden, steht hier „Sonstiges“. Einzelne Fälle sind von Hand entschieden. Das Datum verlinkt die Stelle in der Niederschrift, sofern es eine gibt. Wortführung ist, wer aus den antragstellenden Fraktionen dort als Erste*r zum Antrag spricht."
        >
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Titel, Thema oder Person suchen …"
                value={q}
                onChange={e => {
                  setTyped(e.target.value)
                  update({ suche: e.target.value.trim() || undefined })
                }}
                aria-label="Anträge durchsuchen"
                className="pl-8"
              />
            </div>
            <Segmented
              label="Ergebnis"
              value={result}
              onChange={v => update({ ergebnis: v === 'alle' ? undefined : v })}
              options={[
                ['alle', 'Alle'],
                ['angenommen', 'Angenommen'],
                ['abgelehnt', 'Abgelehnt'],
                ['offen', 'Offen'],
              ]}
            />
          </div>
          {rows.length === 0 ? (
            <Note>Keine Anträge in der aktuellen Auswahl.</Note>
          ) : (
            <MotionList key={`${needle}|${result}|${rows.length}|${inSelection.length}`} rows={rows} />
          )}
        </Section>
      </div>
    </>
  )
}

function MotionList({ rows }: { rows: typeof motions }) {
  const [limit, setLimit] = useState(PAGE_SIZE)
  return (
    <>
      <ol className="divide-y">
        {rows.slice(0, limit).map(m => {
          const i = INDEX.get(m)!
          const [s, ps, t, o] = m
          const title = TITLES[i]
          const by = motionBy[i]
          return (
            <li key={i} className="flex flex-col gap-1.5 py-3 first:pt-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  <SourceLink s={s} page={PAGES[i] ?? undefined}>
                    {fmtDate(sessions[s].date)}
                  </SourceLink>
                </span>
                <span aria-hidden>·</span>
                <span>{gremiumOf(s)}</span>
                {KVONR[i] !== null && (
                  <>
                    <span aria-hidden>·</span>
                    <a
                      href={vorlageUrl(KVONR[i])}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Antrag im Ratsinformationssystem"
                      className="whitespace-nowrap underline decoration-dotted underline-offset-4 hover:text-foreground hover:decoration-solid"
                    >
                      Vorlage {VORLAGEN[i] ?? ''}
                    </a>
                  </>
                )}
              </div>
              <p className={cn('text-sm hyphens-auto', title ? 'font-medium' : 'text-muted-foreground italic')}>
                {title ?? `Titel nicht erkannt (${TOPICS[t]})`}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="h-auto font-normal whitespace-normal">
                  <Dot color={OUTCOME_GROUP_COLOR[outcomeGroup(o)]} className="size-2" />
                  {OUTCOMES[o]}
                </Badge>
                {ps.map(p => (
                  <PartyChip key={p} p={p} />
                ))}
                {title && <span className="text-xs text-muted-foreground">{TOPICS[t]}</span>}
                {by >= 0 && (
                  <span className="text-xs text-muted-foreground">
                    Wortführung: <MemberLink m={by} party={false} dot={false} />
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Note>
          {nf.format(Math.min(limit, rows.length))} von {nf.format(rows.length)} Anträgen
        </Note>
        {limit < rows.length && (
          <Button variant="outline" size="sm" onClick={() => setLimit(l => l + PAGE_SIZE)}>
            Weitere {nf.format(Math.min(PAGE_SIZE, rows.length - limit))} anzeigen
          </Button>
        )}
      </div>
    </>
  )
}
