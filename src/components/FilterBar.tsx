import { ChevronDown, RotateCcw } from 'lucide-react'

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
  GREMIUM_NAMES,
  MAIN_PARTIES,
  PARTIES,
  genderColor,
  TOPICS,
  WPS,
  WP_LABEL,
  YEARS,
  partyColor,
  partyWps,
} from '@/data'
import { rangeWps, wpsRange, type Filters, type TimeRange } from '@/filters'
import { cn } from '@/lib/utils'

import { ChipFilter, Dot, FilterField } from './Shared'

type Props = { f: Filters; set: (f: Filters) => void; reset: () => void; dirty: boolean }

export function FilterBar({ f, set, reset, dirty }: Props) {
  const seated = (w: string) => f.parties.length === 0 || f.parties.some(p => partyWps[p].has(w))
  return (
    <div
      role="search"
      className="sticky top-14 z-10 -mx-4 border-b bg-background/85 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/70"
    >
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <TimeFilter
          value={f}
          onChange={r => set({ ...f, ...r })}
          seated={seated}
          who={f.parties.map(p => PARTIES[p]).join(' / ')}
        />
        <FilterField label="Fraktion">
          <ChipFilter
            label="Fraktion"
            value={f.parties}
            onChange={parties => set({ ...f, parties })}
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
              set({ ...f, gender: vs.find(v => v !== f.gender) ?? null })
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
        <FilterField label="Gremium">
          <MultiDropdown
            label="Gremium"
            all="Rat und Ausschüsse"
            plural="Gremien"
            names={GREMIUM_NAMES}
            value={f.gremien}
            onChange={gremien => set({ ...f, gremien })}
            className="w-56"
          />
        </FilterField>
        <FilterField label="Thema">
          <MultiDropdown
            label="Thema"
            all="Alle Themen"
            plural="Themen"
            names={TOPICS}
            value={f.topics}
            onChange={topics => set({ ...f, topics })}
            className="w-52"
          />
        </FilterField>
        <Button variant="ghost" size="sm" onClick={reset} disabled={!dirty} className="text-muted-foreground">
          <RotateCcw />
          Zurücksetzen
        </Button>
      </div>
    </div>
  )
}

/** Dropdown with checkboxes; an empty selection means "all" (the first entry). */
function MultiDropdown({
  label,
  all,
  plural,
  names,
  value,
  onChange,
  className,
}: {
  label: string
  all: string
  plural: string
  names: string[]
  value: number[]
  onChange: (v: number[]) => void
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={cn('justify-between font-normal', className)} aria-label={label}>
          <span className="truncate">
            {value.length === 0 ? all : value.length === 1 ? names[value[0]] : `${value.length} ${plural}`}
          </span>
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-72">
        <DropdownMenuCheckboxItem
          checked={value.length === 0}
          onSelect={e => e.preventDefault()}
          onCheckedChange={() => onChange([])}
        >
          {all}
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {names.map((n, i) => (
          <DropdownMenuCheckboxItem
            key={n}
            checked={value.includes(i)}
            onSelect={e => e.preventDefault()}
            onCheckedChange={on => onChange(on ? [...value, i] : value.filter(x => x !== i))}
          >
            {n}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * One time filter: Wahlperiode chips are presets for the date range, the year selects fine-tune it.
 * Selecting several Wahlperioden covers everything from the first to the last.
 */
export function TimeFilter({
  value,
  onChange,
  seated = () => true,
  who = '',
}: {
  value: TimeRange
  onChange: (r: TimeRange) => void
  seated?: (wp: string) => boolean
  who?: string
}) {
  const set = (r: TimeRange) => onChange(r.from > r.to ? { ...r, to: `${r.from.slice(0, 4)}-12-31` } : r)
  return (
    <FilterField label="Zeitraum">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ChipFilter
          label="Wahlperiode"
          value={rangeWps(value)}
          onChange={wps => set(wpsRange(wps))}
          options={WPS.map(w => ({
            v: w as string,
            label: w,
            disabled: !seated(w),
            title: seated(w) ? WP_LABEL[w] : `${WP_LABEL[w]}: ${who} war in dieser Wahlperiode nicht im Rat`,
          }))}
        />
        <div className="flex items-center gap-1.5">
          <YearSelect
            label="von"
            value={+value.from.slice(0, 4)}
            onChange={y => set({ ...value, from: `${y}-01-01` })}
          />
          <span className="text-muted-foreground">–</span>
          <YearSelect label="bis" value={+value.to.slice(0, 4)} onChange={y => set({ ...value, to: `${y}-12-31` })} />
        </div>
      </div>
    </FilterField>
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
