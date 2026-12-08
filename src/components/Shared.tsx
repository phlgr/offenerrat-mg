import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TableHead } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PARTIES, TOPICS, gremiumOf, partyColor, members, minutesUrl, sessions } from '@/data'
import { cn } from '@/lib/utils'
import { fmtDate, fmtLift, fmtPct, substantive } from '@/stats'
import { memberLink, partyLink } from '@/ui'

export function Dot({ color, className }: { color: string; className?: string }) {
  return (
    <i
      aria-hidden
      className={cn('inline-block size-2.5 shrink-0 rounded-[3px]', className)}
      style={{ background: color }}
    />
  )
}

export function PartyChip({ p, link = true, children }: { p: number; link?: boolean; children?: ReactNode }) {
  const inner = (
    <>
      <Dot color={partyColor(p)} className="size-2" />
      {children ?? PARTIES[p]}
    </>
  )
  return link ? (
    <Badge variant="outline" asChild className="font-normal">
      <Link {...partyLink(p)}>{inner}</Link>
    </Badge>
  ) : (
    <Badge variant="outline" className="font-normal">
      {inner}
    </Badge>
  )
}

export function MemberLink({ m, party = true, dot = true }: { m: number; party?: boolean; dot?: boolean }) {
  return (
    <Link
      className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
      {...memberLink(m)}
    >
      {dot && <Dot color={partyColor(members[m].party)} className="size-2" />}
      <span className="min-w-0">
        {members[m].name}
        {party && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{PARTIES[members[m].party]}</span>}
        {members[m].sb && <SbMark className="ml-1.5" />}
      </span>
    </Link>
  )
}

/** Sortable "Wortmeldungen" column header shared by the people tables (most first, or fewest first) */
export function WortmeldungenHead({ fewest, onToggle }: { fewest: boolean; onToggle: () => void }) {
  return (
    <TableHead className="text-right" aria-sort={fewest ? 'ascending' : 'descending'}>
      <button
        type="button"
        onClick={onToggle}
        title={fewest ? 'Meiste Wortmeldungen zuerst' : 'Wenigste Wortmeldungen zuerst'}
        className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="sm:hidden">Wortm.</span>
        <span className="hidden sm:inline">Wortmeldungen</span>
        {fewest ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
      </button>
    </TableHead>
  )
}

export function SbMark({ className }: { className?: string }) {
  return (
    <abbr
      title="sachkundige Bürgerin / sachkundiger Bürger: sitzt für die Fraktion in Ausschüssen, nicht im Rat"
      className={cn('text-xs font-normal text-muted-foreground no-underline', className)}
    >
      sB
    </abbr>
  )
}

export function SourceLink({ s, page, children }: { s: number; page?: number; children?: ReactNode }) {
  const url = minutesUrl(s, page)
  const label = children ?? (page ? `S. ${page}` : 'PDF')
  if (!url) return <span className="text-muted-foreground">{label}</span>
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Niederschrift ${gremiumOf(s)} vom ${fmtDate(sessions[s].date)}${page ? `, Seite ${page}` : ''} (PDF im Ratsinformationssystem)`}
      className="whitespace-nowrap text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground hover:decoration-solid"
    >
      {label}
    </a>
  )
}

export function Kpis({ items }: { items: [ReactNode, string][] }) {
  return (
    <div
      className={cn('grid grid-cols-2 gap-3', items.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-6')}
    >
      {items.map(([v, l]) => (
        <Card key={l} size="sm" className="gap-1">
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums">{v}</div>
            <div className="text-xs text-muted-foreground">{l}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('min-w-0', className)}>
      {action ? (
        <CardHeader className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1">
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription className="text-xs">{description}</CardDescription>}
          </div>
          {action}
        </CardHeader>
      ) : (
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="text-xs">{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  )
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}</div>
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-xs text-muted-foreground', className)}>{children}</p>
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map(([n, c]) => (
        <span key={n} className="inline-flex items-center gap-1.5">
          <Dot color={c} />
          {n}
        </span>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: [T, string][]
  label: string
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      spacing={0}
      value={value}
      aria-label={label}
      onValueChange={v => v && onChange(v as T)}
    >
      {options.map(([v, l]) => (
        <ToggleGroupItem key={v} value={v}>
          {l}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function ChipFilter<T extends string | number>({
  value,
  onChange,
  options,
  label,
}: {
  value: T[]
  onChange: (v: T[]) => void
  options: { v: T; label: ReactNode; disabled?: boolean; title?: string }[]
  label: string
}) {
  const byKey = new Map(options.map(o => [String(o.v), o.v]))
  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      size="sm"
      spacing={1}
      aria-label={label}
      className="flex-wrap"
      value={value.map(String)}
      onValueChange={vs => onChange(vs.map(k => byKey.get(k)!))}
    >
      {options.map(o => (
        <ToggleGroupItem
          key={String(o.v)}
          value={String(o.v)}
          disabled={o.disabled}
          title={o.title}
          className="rounded-full! px-2.5 font-normal data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      {children}
    </div>
  )
}

export function TopicBars({
  counts,
  base,
  refLabel,
  color,
  what = 'Wortmeldungen',
}: {
  counts: number[]
  base: number[]
  refLabel: string
  color: string
  what?: string
}) {
  const own = counts.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)
  const refSum = base.reduce((a, v, i) => a + (substantive(i) ? v : 0), 0)
  const rows = TOPICS.map((t, i) => ({
    t,
    i,
    n: counts[i],
    s: own ? counts[i] / own : 0,
    r: refSum ? base[i] / refSum : 0,
  }))
    .filter(r => substantive(r.i) && (r.n > 0 || r.r > 0.02))
    .sort((a, b) => b.s - a.s || b.r - a.r)
  const max = Math.max(0.01, ...rows.map(r => Math.max(r.s, r.r)))
  if (!own) return <Note>Keine inhaltlich zugeordneten {what}.</Note>
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Dot color={color} />
          Anteil
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-3 w-0.5 rounded-sm bg-foreground" />
          {refLabel}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {rows.map(r => {
          const lift = r.r ? r.s / r.r : 0
          const strong = lift >= 1.3 && r.n >= 3
          return (
            <div
              className="grid grid-cols-[minmax(0,7.5rem)_1fr_4rem] items-center gap-2 text-xs sm:grid-cols-[minmax(0,12rem)_1fr_5rem]"
              key={r.i}
              title={`${r.t}: ${r.n} · ${fmtPct(r.s)} (${refLabel}: ${fmtPct(r.r)})`}
            >
              <span className={cn('truncate', strong && 'font-semibold')}>{r.t}</span>
              <div className="relative h-3 rounded-sm bg-muted">
                <div
                  className="h-full min-w-0.5 rounded-sm"
                  style={{ width: `${(r.s / max) * 100}%`, background: color }}
                />
                {r.r > 0 && (
                  <div
                    className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-sm bg-foreground ring-2 ring-card"
                    style={{ left: `${(r.r / max) * 100}%` }}
                  />
                )}
              </div>
              <span className="text-right text-muted-foreground tabular-nums">
                {r.n ? fmtPct(r.s) : '–'}
                {strong && <b className="text-foreground"> {fmtLift(lift)}</b>}
              </span>
            </div>
          )
        })}
      </div>
      <Note className="mt-3">
        Anteil an den inhaltlich zugeordneten {what} (ohne Formalia und „Sonstiges“). Fett: mindestens 1,3-mal so häufig
        wie im Vergleich ({refLabel}).
      </Note>
    </div>
  )
}

export function BarRow({
  label,
  value,
  share,
  color,
  children,
}: {
  label: ReactNode
  value: ReactNode
  share: number
  color?: string
  children?: ReactNode
}) {
  return (
    <div className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-2 text-xs sm:grid-cols-[minmax(0,11rem)_1fr_auto]">
      <span className="truncate">{label}</span>
      <div className="flex h-3 gap-0.5" style={{ width: `${Math.max(share * 100, 1)}%` }}>
        {children ?? <div className="h-full flex-1 rounded-sm" style={{ background: color }} />}
      </div>
      <span className="text-muted-foreground tabular-nums">{value}</span>
    </div>
  )
}

export function PageHero({
  eyebrow,
  title,
  children,
  aside,
}: {
  eyebrow: string
  title: ReactNode
  children?: ReactNode
  aside?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <Link
          to="/mitglieder/"
          className="text-xs font-medium tracking-wide text-muted-foreground uppercase hover:text-foreground"
        >
          ← {eyebrow}
        </Link>
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {children}
      </div>
      {aside}
    </div>
  )
}
