import { ChevronDown, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  GENDERS,
  GENDER_LABEL,
  MAIN_PARTIES,
  PARTIES,
  genderColor,
  TOPICS,
  WPS,
  WP_LABEL,
  YEARS,
  memberWps,
  members,
  partyColor,
  partyWps,
  sessions,
  speech,
} from '@/data'
import type { Filters } from '@/filters'

import { ChipFilter, Dot, FilterField } from './Shared'

type Props = { f: Filters; set: (f: Filters) => void; reset: () => void; dirty: boolean }
const ALL = 'all'

export function FilterBar({ f, set, reset, dirty }: Props) {
  // members that spoke within the current period/party selection, sorted by activity
  const memberOptions = useMemo(() => {
    const cnt = new Map<number, number>()
    for (const [s, m] of speech) {
      const ses = sessions[s]
      if ((f.wps.length && !f.wps.includes(ses.wp)) || ses.year < f.from || ses.year > f.to) continue
      if (f.parties.length && !f.parties.includes(members[m].party)) continue
      if (f.gender !== null && members[m].gender !== f.gender) continue
      cnt.set(m, (cnt.get(m) ?? 0) + 1)
    }
    return [...cnt.entries()].sort((a, b) => b[1] - a[1])
  }, [f.wps, f.from, f.to, f.parties, f.gender])

  const seated = (w: string) =>
    f.member !== null ? memberWps[f.member].has(w) : f.parties.length === 0 || f.parties.some(p => partyWps[p].has(w))
  const who = f.member !== null ? members[f.member].name : f.parties.map(p => PARTIES[p]).join(' / ')

  return (
    <div
      role="search"
      className="sticky top-14 z-10 -mx-4 border-b bg-background/85 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/70"
    >
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <FilterField label="Wahlperiode">
          <ChipFilter
            label="Wahlperiode"
            value={f.wps}
            onChange={wps => set({ ...f, wps })}
            options={WPS.map(w => ({
              v: w,
              label: w,
              disabled: !seated(w),
              title: seated(w) ? WP_LABEL[w] : `${WP_LABEL[w]}: ${who} war in dieser Wahlperiode nicht im Rat`,
            }))}
          />
        </FilterField>
        <FilterField label="Jahre">
          <div className="flex items-center gap-1.5">
            <YearSelect label="von" value={f.from} onChange={from => set({ ...f, from })} />
            <span className="text-muted-foreground">–</span>
            <YearSelect label="bis" value={f.to} onChange={to => set({ ...f, to })} />
          </div>
        </FilterField>
        <FilterField label="Fraktion">
          <ChipFilter
            label="Fraktion"
            value={f.parties}
            onChange={parties => set({ ...f, parties, member: null })}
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
        </FilterField>
        <FilterField label="Geschlecht">
          <ChipFilter
            label="Geschlecht"
            value={f.gender === null ? [] : [f.gender]}
            onChange={vs => {
              // single choice: the newly pressed chip wins, pressing the active one clears it
              const gender = vs.find(v => v !== f.gender) ?? null
              set({
                ...f,
                gender,
                member: f.member !== null && gender !== null && members[f.member].gender !== gender ? null : f.member,
              })
            }}
            options={GENDERS.map(g => ({
              v: g as number,
              label: (
                <>
                  <Dot color={genderColor(g)} className="size-2" />
                  {GENDER_LABEL[g]}
                </>
              ),
            }))}
          />
        </FilterField>
        <FilterField label="Mitglied">
          <Select
            value={f.member === null ? ALL : String(f.member)}
            onValueChange={v => set({ ...f, member: v === ALL ? null : +v })}
          >
            <SelectTrigger size="sm" className="w-56" aria-label="Mitglied">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value={ALL}>Alle ({memberOptions.length})</SelectItem>
              {f.member !== null && !memberOptions.some(([m]) => m === f.member) && (
                <SelectItem value={String(f.member)}>
                  {members[f.member].name} ({PARTIES[members[f.member].party]})
                </SelectItem>
              )}
              {memberOptions.map(([m, n]) => (
                <SelectItem key={m} value={String(m)}>
                  <Dot color={partyColor(members[m].party)} className="size-2" />
                  {members[m].name}
                  <span className="text-xs text-muted-foreground">
                    {PARTIES[members[m].party]} · {n}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField label="Thema">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="w-52 justify-between font-normal" aria-label="Thema">
                <span className="truncate">
                  {f.topics.length === 0
                    ? 'Alle Themen'
                    : f.topics.length === 1
                      ? TOPICS[f.topics[0]]
                      : `${f.topics.length} Themen`}
                </span>
                <ChevronDown className="text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-60">
              <DropdownMenuCheckboxItem
                checked={f.topics.length === 0}
                onSelect={e => e.preventDefault()}
                onCheckedChange={() => set({ ...f, topics: [] })}
              >
                Alle Themen
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              {TOPICS.map((t, i) => (
                <DropdownMenuCheckboxItem
                  key={t}
                  checked={f.topics.includes(i)}
                  onSelect={e => e.preventDefault()}
                  onCheckedChange={on => set({ ...f, topics: on ? [...f.topics, i] : f.topics.filter(x => x !== i) })}
                >
                  {t}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </FilterField>
        <Button variant="ghost" size="sm" onClick={reset} disabled={!dirty} className="text-muted-foreground">
          <RotateCcw />
          Zurücksetzen
        </Button>
      </div>
    </div>
  )
}

function YearSelect({ label, value, onChange }: { label: string; value: number; onChange: (y: number) => void }) {
  return (
    <Select value={String(value)} onValueChange={v => onChange(+v)}>
      <SelectTrigger size="sm" className="w-[5.5rem]" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {YEARS.map(y => (
          <SelectItem key={y} value={String(y)}>
            {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
