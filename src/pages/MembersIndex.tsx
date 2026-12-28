import { Link, useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react'

import { Council } from '@/components/Council'
import { ChipFilter, Dot, Note, PartyChip, SbMark, Section, WortmeldungenHead } from '@/components/Shared'
import { PartySwitches } from '@/components/Switches'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  GENDERS,
  GENDER_LABEL,
  MAIN_PARTIES,
  PARTIES,
  PARTY_SLUGS,
  TOPICS,
  WPS,
  WP_LABEL,
  genderColor,
  members,
  partyColor,
  people,
  personOf,
  sessions,
  silentWps,
  speech,
} from '@/data'
import { useUrlSearch } from '@/hooks/hydrated'
import { cn } from '@/lib/utils'
import { focusTopic, nf, pf, spanLabel, topicCounts, yearSpan } from '@/stats'
import { memberLink, partyLink } from '@/ui'

function compute(wps: string[]) {
  const sp = wps.length ? speech.filter(r => wps.includes(sessions[r[0]].wp)) : speech
  const all = topicCounts(sp)
  const inWps = (w: string) => !wps.length || wps.includes(w)
  const by = people.map(() => [] as typeof speech)
  for (const r of sp) by[personOf[r[1]]].push(r)
  const rows = people
    .map((p, i) => {
      const own = by[i]
      const n = (id: number) => own.filter(r => r[1] === id).length
      const spoke = p.ids.filter(id => n(id) > 0).sort((a, b) => n(b) - n(a))
      const silent = p.ids.filter(id => silentWps[id].some(inWps))
      return {
        p,
        ids: spoke.length ? spoke : silent,
        n: own.length,
        quiet: spoke.length ? [] : WPS.filter(w => silent.some(id => silentWps[id].includes(w)) && inWps(w)),
        span: yearSpan(own.map(r => r[0])),
        focus: focusTopic(topicCounts(own), all),
      }
    })
    .filter(r => r.ids.length > 0)
    .sort((a, b) => b.n - a.n)
  const partyTotals = PARTIES.map((_, p) => ({
    n: sp.filter(r => members[r[1]].party === p).length,
    people: rows.filter(r => r.ids.some(id => members[id].party === p)).length,
  }))
  return { rows, partyTotals }
}
const ALL = compute([])

const ROLES = ['rat', 'sb']
const GENDER_SLUGS: Record<string, number> = { frauen: 1, maenner: 0 }
const genderSlug = (g: number) => (g === 1 ? 'frauen' : 'maenner')
export type MembersSearch = {
  suche?: string
  partei?: string
  rolle?: string
  geschlecht?: string
  sortierung?: string
  wp?: string
}

type MemberStats = ReturnType<typeof compute>['rows'][number]

// memoized, so that a keystroke or a click on a filter repaints at once and the tables follow in a deferred render
const MemberRow = memo(function MemberRow({ r, total }: { r: MemberStats; total: number }) {
  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        <Link className="font-medium underline-offset-4 hover:underline" {...memberLink(r.ids[0])}>
          {r.p.name}
        </Link>
        {members[r.ids[0]].sb && (
          <>
            {' '}
            <SbMark />
          </>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {r.ids.map(id => (
            <PartyChip key={id} p={members[id].party} />
          ))}
        </div>
      </TableCell>
      <TableCell className={cn('text-right tabular-nums', r.n === 0 && 'text-muted-foreground')}>
        {nf.format(r.n)}
      </TableCell>
      <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
        {total ? pf.format(r.n / total) : '–'}
      </TableCell>
      <TableCell className="hidden text-muted-foreground sm:table-cell">
        {r.focus === null ? '–' : TOPICS[r.focus]}
      </TableCell>
      <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
        {r.quiet.length ? `WP ${r.quiet.join(', ')}` : spanLabel(r.span)}
      </TableCell>
    </TableRow>
  )
})

const MemberRows = memo(function MemberRows({
  list,
  total,
  fewest,
  onToggle,
}: {
  list: MemberStats[]
  total: number
  fewest: boolean
  onToggle: () => void
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Fraktion</TableHead>
          <WortmeldungenHead fewest={fewest} onToggle={onToggle} />
          <TableHead
            className="hidden text-right sm:table-cell"
            title="Anteil an den Wortmeldungen der angezeigten Personen"
          >
            Anteil
          </TableHead>
          <TableHead className="hidden sm:table-cell">Schwerpunkt</TableHead>
          <TableHead className="hidden sm:table-cell">aktiv</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {list.map(r => (
          <MemberRow key={r.p.slug} r={r} total={total} />
        ))}
      </TableBody>
    </Table>
  )
})

const PartyCards = memo(function PartyCards({ totals }: { totals: ReturnType<typeof compute>['partyTotals'] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {PARTIES.map(
        (name, p) =>
          totals[p].n > 0 && (
            <Link
              key={p}
              {...partyLink(p)}
              className="group rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Card size="sm" className="h-full transition-colors group-hover:bg-muted/50">
                <CardContent className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-2 font-medium">
                    <Dot color={partyColor(p)} />
                    {name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {nf.format(totals[p].people)} Mitglieder · {nf.format(totals[p].n)} Wortm.
                  </span>
                </CardContent>
              </Card>
            </Link>
          ),
      )}
    </div>
  )
})

export function MembersIndex() {
  const search: MembersSearch = useUrlSearch('/mitglieder')
  const navigate = useNavigate({ from: '/mitglieder' })
  const update = useCallback(
    (next: MembersSearch) =>
      void navigate({ search: prev => ({ ...prev, ...next }), replace: true, resetScroll: false }),
    [navigate],
  )
  const [typed, setQ] = useState<string | null>(null)
  const q = typed ?? search.suche ?? ''
  const party = PARTY_SLUGS.includes(search.partei ?? '') ? PARTY_SLUGS.indexOf(search.partei!) : null
  const role = ROLES.includes(search.rolle ?? '') ? ROLES.indexOf(search.rolle!) : null
  const gender = GENDER_SLUGS[search.geschlecht ?? ''] ?? null
  const fewest = search.sortierung === 'wenigste'
  const wpParam = search.wp ?? ''
  const wps = useMemo(() => WPS.filter(w => wpParam.split(',').includes(w)), [wpParam])
  const setParty = (p: number | null) => update({ partei: p === null ? undefined : PARTY_SLUGS[p] })
  const setRole = (r: number | null) => update({ rolle: r === null ? undefined : ROLES[r] })
  const setGender = (g: number | null) => update({ geschlecht: g === null ? undefined : genderSlug(g) })
  const toggleSort = useCallback(() => update({ sortierung: fewest ? undefined : 'wenigste' }), [update, fewest])
  const setWps = (v: string[]) => update({ wp: v.length ? WPS.filter(w => v.includes(w)).join(',') : undefined })
  const wanted = useMemo(
    () => ({ needle: q.trim().toLowerCase(), party, role, gender, fewest, wps }),
    [q, party, role, gender, fewest, wps],
  )
  const shown = useDeferredValue(wanted)
  const { rows, partyTotals } = useMemo(() => (shown.wps.length ? compute(shown.wps) : ALL), [shown.wps])
  const list = useMemo(() => {
    const hits = rows.filter(
      r =>
        (!shown.needle || r.p.name.toLowerCase().includes(shown.needle)) &&
        (shown.party === null || r.ids.some(id => members[id].party === shown.party)) &&
        (shown.role === null || members[r.ids[0]].sb === (shown.role === 1)) &&
        (shown.gender === null || members[r.ids[0]].gender === shown.gender),
    )
    return shown.fewest ? [...hits].reverse() : hits
  }, [rows, shown])
  const listTotal = list.reduce((sum, r) => sum + r.n, 0)

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Mitglieder &amp; Fraktionen</h1>
        <p className="text-sm text-muted-foreground">
          Eine Seite je Person und Fraktion, mit Wortmeldungen pro Jahr, Themen, Anträgen und gemeinsamen Anträgen mit
          anderen Fraktionen.
        </p>
      </div>

      <Council />

      <PartyCards totals={partyTotals} />

      <Section
        title="Personen"
        description={`${rows.length} Personen in Rat oder Ausschüssen, ${shown.wps.length ? `Wahlperiode ${shown.wps.join(', ')}` : '2003–2026'}: alle mit mindestens einer erfassten Wortmeldung und Ratsmitglieder ohne erfasste Wortmeldung. sB steht für sachkundige Bürgerin oder sachkundiger Bürger. Der Schwerpunkt ist das Thema, das bei der Person häufiger vorkommt als bei allen zusammen`}
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Name suchen …"
              value={q}
              onChange={e => {
                setQ(e.target.value)
                update({ suche: e.target.value.trim() || undefined })
              }}
              aria-label="Name suchen"
              className="pl-8"
            />
          </div>
          <ChipFilter
            label="Fraktion"
            value={party === null ? [] : [party]}
            onChange={v => setParty(v.length ? v[v.length - 1] : null)}
            options={MAIN_PARTIES.map(p => ({
              v: p,
              disabled: partyTotals[p].people === 0 && party !== p,
              label: (
                <>
                  <Dot color={partyColor(p)} className="size-2" />
                  {PARTIES[p]}
                </>
              ),
            }))}
          />
          <ChipFilter
            label="Rolle"
            value={role === null ? [] : [role]}
            onChange={v => setRole(v.length ? v[v.length - 1] : null)}
            options={[
              { v: 0, label: 'Ratsmitglieder' },
              {
                v: 1,
                label: 'Sachkundige Bürger*innen',
                title: 'sitzen für eine Fraktion in Ausschüssen, nicht im Rat',
              },
            ]}
          />
          <ChipFilter
            label="Geschlecht"
            value={gender === null ? [] : [gender]}
            onChange={v => setGender(v.length ? v[v.length - 1] : null)}
            options={GENDERS.map(g => ({
              v: g,
              label: (
                <>
                  <Dot color={genderColor(g)} className="size-2" />
                  {GENDER_LABEL[g]}
                </>
              ),
            }))}
          />
          <ChipFilter
            label="Wahlperiode"
            value={wps}
            onChange={setWps}
            options={WPS.map(w => ({ v: w as string, label: w, title: WP_LABEL[w] }))}
          />
        </div>
        <MemberRows list={list} total={listTotal} fewest={shown.fewest} onToggle={toggleSort} />
        {list.length === 0 && <Note className="py-6 text-center">Keine Treffer.</Note>}
      </Section>

      <PartySwitches />
    </>
  )
}
