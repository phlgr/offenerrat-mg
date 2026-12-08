import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Council } from '@/components/Council'
import { ChipFilter, Dot, Note, PartyChip, SbMark, Section } from '@/components/Shared'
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
import { useHydrated } from '@/hooks/hydrated'
import { focusTopic, nf, pf, spanLabel, topicCounts, yearSpan } from '@/stats'
import { memberLink, partyLink } from '@/ui'

function compute(wps: string[]) {
  const sp = wps.length ? speech.filter(r => wps.includes(sessions[r[0]].wp)) : speech
  const all = topicCounts(sp)
  const by = people.map(() => [] as typeof speech)
  for (const r of sp) by[personOf[r[1]]].push(r)
  const rows = people
    .map((p, i) => {
      const own = by[i]
      const n = (id: number) => own.filter(r => r[1] === id).length
      const spoke = p.ids.filter(id => n(id) > 0).sort((a, b) => n(b) - n(a))
      const silent = p.ids.filter(id => silentWps[id].some(w => !wps.length || wps.includes(w)))
      return {
        p,
        ids: spoke.length ? spoke : silent,
        n: own.length,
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

export function MembersIndex() {
  const raw = useSearch({ from: '/mitglieder' })
  const search: MembersSearch = useHydrated() ? raw : {}
  const navigate = useNavigate({ from: '/mitglieder' })
  const update = (next: MembersSearch) =>
    void navigate({ search: prev => ({ ...prev, ...next }), replace: true, resetScroll: false })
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
  const toggleSort = () => update({ sortierung: fewest ? undefined : 'wenigste' })
  const setWps = (v: string[]) => update({ wp: v.length ? WPS.filter(w => v.includes(w)).join(',') : undefined })
  const { rows, partyTotals } = useMemo(() => (wps.length ? compute(wps) : ALL), [wps])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const hits = rows.filter(
      r =>
        (!needle || r.p.name.toLowerCase().includes(needle)) &&
        (party === null || r.ids.some(id => members[id].party === party)) &&
        (role === null || members[r.ids[0]].sb === (role === 1)) &&
        (gender === null || members[r.ids[0]].gender === gender),
    )
    return fewest ? [...hits].reverse() : hits
  }, [rows, q, party, role, gender, fewest])
  const listTotal = list.reduce((sum, r) => sum + r.n, 0)

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Mitglieder &amp; Fraktionen</h1>
        <p className="text-sm text-muted-foreground">Profilseiten mit Themen, Aktivität, Anträgen und Kooperationen</p>
      </div>

      <Council />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {PARTIES.map(
          (name, p) =>
            partyTotals[p].n > 0 && (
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
                      {nf.format(partyTotals[p].people)} Mitglieder · {nf.format(partyTotals[p].n)} Wortm.
                    </span>
                  </CardContent>
                </Card>
              </Link>
            ),
        )}
      </div>

      <Section
        title="Personen"
        description={`${rows.length} Personen in Rat oder Ausschüssen, ${wps.length ? `Wahlperiode ${WPS.filter(w => wps.includes(w)).join(', ')}` : '2003–2026'}: alle mit mindestens einer Wortmeldung und Ratsmitglieder ohne Wortmeldung. sB = sachkundige Bürgerin / sachkundiger Bürger. Schwerpunkt = im Vergleich zu allen überdurchschnittlich häufiges Thema`}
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
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Fraktion</TableHead>
              <TableHead className="text-right" aria-sort={fewest ? 'ascending' : 'descending'}>
                <button
                  type="button"
                  onClick={toggleSort}
                  title={fewest ? 'Meiste Wortmeldungen zuerst' : 'Wenigste Wortmeldungen zuerst'}
                  className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="sm:hidden">Wortm.</span>
                  <span className="hidden sm:inline">Wortmeldungen</span>
                  {fewest ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
                </button>
              </TableHead>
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
              <TableRow key={r.p.slug}>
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
                <TableCell className="text-right tabular-nums">{nf.format(r.n)}</TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {listTotal ? pf.format(r.n / listTotal) : '–'}
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {r.focus === null ? '–' : TOPICS[r.focus]}
                </TableCell>
                <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                  {spanLabel(r.span)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {list.length === 0 && <Note className="py-6 text-center">Keine Treffer.</Note>}
      </Section>

      <PartySwitches />
    </>
  )
}
