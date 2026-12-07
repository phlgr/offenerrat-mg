import { Link } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { ChipFilter, Dot, Note, PartyChip, Section } from '@/components/Shared'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MAIN_PARTIES, PARTIES, TOPICS, members, partyColor, people, personOf, speech } from '@/data'
import { focusTopic, nf, spanLabel, topicCounts, yearSpan } from '@/stats'
import { memberLink, partyLink } from '@/ui'

const rows = (() => {
  const all = topicCounts(speech)
  const by = people.map(() => [] as typeof speech)
  for (const r of speech) by[personOf[r[1]]].push(r)
  return people
    .map((p, i) => {
      const sp = by[i]
      const n = (id: number) => sp.filter(r => r[1] === id).length
      const ids = [...p.ids].sort((a, b) => n(b) - n(a))
      return { p, ids, n: sp.length, span: yearSpan(sp.map(r => r[0])), focus: focusTopic(topicCounts(sp), all) }
    })
    .filter(r => r.n > 0)
    .sort((a, b) => b.n - a.n)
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
    return rows.filter(
      r =>
        (!needle || r.p.name.toLowerCase().includes(needle)) &&
        (party === null || r.ids.some(id => members[id].party === party)),
    )
  }, [q, party])

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Mitglieder &amp; Fraktionen</h1>
        <p className="text-sm text-muted-foreground">Profilseiten mit Themen, Aktivität, Anträgen und Kooperationen</p>
      </div>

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
        title="Ratsmitglieder"
        description={`${rows.length} Personen mit mindestens einer Wortmeldung, 2003–2026. Schwerpunkt = im Vergleich zum Rat überdurchschnittlich häufiges Thema`}
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Name suchen …"
              value={q}
              onChange={e => setQ(e.target.value)}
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
              label: (
                <>
                  <Dot color={partyColor(p)} className="size-2" />
                  {PARTIES[p]}
                </>
              ),
            }))}
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Fraktion</TableHead>
              <TableHead className="text-right">Wortmeldungen</TableHead>
              <TableHead>Schwerpunkt</TableHead>
              <TableHead>aktiv</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map(r => (
              <TableRow key={r.p.slug}>
                <TableCell>
                  <Link className="font-medium underline-offset-4 hover:underline" {...memberLink(r.ids[0])}>
                    {r.p.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {r.ids.map(id => (
                      <PartyChip key={id} p={members[id].party} />
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{nf.format(r.n)}</TableCell>
                <TableCell className="text-muted-foreground">{r.focus === null ? '–' : TOPICS[r.focus]}</TableCell>
                <TableCell className="text-muted-foreground tabular-nums">{spanLabel(r.span)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {list.length === 0 && <Note className="py-6 text-center">Keine Treffer.</Note>}
      </Section>
    </>
  )
}
