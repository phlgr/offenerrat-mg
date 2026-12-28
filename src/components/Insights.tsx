import { useMemo } from 'react'

import { MAIN_PARTIES, PARTIES, TOPICS, partyColor, sessions } from '@/data'
import type { Filtered, Filters } from '@/filters'
import { cn, edgeOf } from '@/lib/utils'
import { fmtLift, fmtPct, nf, substantive } from '@/stats'
import { seqCell, seqInk } from '@/ui'

import { Dot, Note, Section } from './Shared'

type SetF = (f: Filters) => void
const topicIdx = TOPICS.map((_, i) => i).filter(substantive)

export function TopicTrends({ d, f, set }: { d: Filtered; f: Filters; set: SetF }) {
  const { years, rows } = useMemo(() => {
    const ys = [...new Set(d.ses.map(s => s.year))].sort((a, b) => a - b)
    const at = new Map(ys.map((y, i) => [y, i]))
    const counts = topicIdx.map(() => ys.map(() => 0))
    const totals = ys.map(() => 0)
    for (const [s, , t] of d.spAllTopics) {
      const j = at.get(sessions[s].year)
      const k = topicIdx.indexOf(t)
      if (j === undefined || k < 0) continue
      counts[k][j]++
      totals[j]++
    }
    const trends = topicIdx.map((t, k) => {
      const share = counts[k].map((n, j) => (totals[j] >= 20 ? n / totals[j] : null))
      const n = counts[k].reduce((a, v) => a + v, 0)
      let peak = -1
      share.forEach((v, j) => {
        if (v !== null && (peak < 0 || v > (share[peak] ?? 0))) peak = j
      })
      return { t, n, share, peak }
    })
    return { years: ys, rows: trends }
  }, [d])
  const toggle = (t: number) =>
    set({ ...f, topics: f.topics.includes(t) ? f.topics.filter(x => x !== t) : [...f.topics, t] })
  return (
    <Section
      title="Themenkonjunktur"
      description="Anteil jedes Themas an den inhaltlich zugeordneten Wortmeldungen, je Jahr. Jede Kurve hat ihre eigene Skala; markiert ist das Spitzenjahr. Klick schaltet den Themenfilter um"
    >
      {years.length < 2 ? (
        <Note>Für einen Zeitverlauf braucht es mindestens zwei Jahre in der Auswahl.</Note>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map(r => (
            <button
              key={r.t}
              onClick={() => toggle(r.t)}
              aria-pressed={f.topics.includes(r.t)}
              className={cn(
                'group flex min-w-0 flex-col gap-1 rounded-md p-1.5 text-left hover:bg-muted/60',
                f.topics.includes(r.t) && 'bg-muted ring-1 ring-foreground/20',
              )}
            >
              <span className="truncate text-xs font-medium" title={TOPICS[r.t]}>
                {TOPICS[r.t]}
              </span>
              <Spark share={r.share} peak={r.peak} years={years} label={TOPICS[r.t]} />
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {r.peak >= 0 ? (
                  <>
                    Spitze {years[r.peak]}: <b className="text-foreground">{fmtPct(r.share[r.peak] ?? 0)}</b>
                  </>
                ) : (
                  '–'
                )}
              </span>
            </button>
          ))}
        </div>
      )}
      <Note className="mt-3">
        {years.length > 1 && `Ein Balken je Jahr, ${years[0]} bis ${years[years.length - 1]}. `}Jahre mit weniger als 20
        zugeordneten Wortmeldungen bleiben leer.
      </Note>
    </Section>
  )
}

function Spark({
  share,
  peak,
  years,
  label,
  color,
  reference,
}: {
  share: (number | null)[]
  peak: number
  years: number[]
  label: string
  color?: string
  reference?: (number | null)[]
}) {
  const max = Math.max(0.0001, ...share.map(v => v ?? 0), ...(reference ?? []).map(v => v ?? 0))
  const W = 100
  const H = 32
  const bw = W / share.length
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-10 w-full overflow-visible"
      role="img"
      aria-label={`${label}: Anteil je Jahr ${years[0]}–${years[years.length - 1]}`}
    >
      <line x1={0} x2={W} y1={H} y2={H} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
      {share.map((v, j) =>
        v === null ? null : (
          <rect
            key={j}
            x={j * bw + bw * 0.15}
            width={bw * 0.7}
            y={H - (v / max) * H}
            height={Math.max((v / max) * H, v > 0 ? 0.8 : 0)}
            rx={0.6}
            fill={
              color
                ? j === peak
                  ? color
                  : `color-mix(in oklab, ${color} 55%, var(--card))`
                : j === peak
                  ? 'var(--seq1)'
                  : 'color-mix(in oklab, var(--seq1) 45%, var(--seq0))'
            }
            stroke={color && edgeOf(color)}
            vectorEffect="non-scaling-stroke"
          >
            <title>{`${years[j]}: ${fmtPct(v)}${reference?.[j] != null ? ` (Rat gesamt ${fmtPct(reference[j])})` : ''}`}</title>
          </rect>
        ),
      )}
      {reference &&
        // the card-colored line underneath keeps the reference visible on a black bar
        (
          [
            ['var(--card)', 4],
            ['var(--foreground)', 1.5],
          ] as const
        ).map(([stroke, width]) => (
          <path
            key={stroke}
            d={reference.map((v, j) => (v === null ? '' : `M${j * bw},${H - (v / max) * H}h${bw}`)).join('')}
            fill="none"
            stroke={stroke}
            strokeWidth={width}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        ))}
    </svg>
  )
}

type Row = readonly [session: number, member: number, topic: number, ...rest: number[]]

function sharesByYear(rows: readonly Row[], years: number[], min: number) {
  const at = new Map(years.map((y, i) => [y, i]))
  const counts = topicIdx.map(() => years.map(() => 0))
  const totals = years.map(() => 0)
  for (const [s, , t] of rows) {
    const j = at.get(sessions[s].year)
    const k = topicIdx.indexOf(t)
    if (j === undefined || k < 0) continue
    counts[k][j]++
    totals[j]++
  }
  return {
    n: counts.map(c => c.reduce((a, v) => a + v, 0)),
    share: counts.map(c => c.map((n, j) => (totals[j] >= min ? n / totals[j] : null))),
  }
}

export function PartyTopicTrends({
  own,
  all,
  color,
  name,
}: {
  own: readonly Row[]
  all: readonly Row[]
  color: string
  name: string
}) {
  const { years, rows } = useMemo(() => {
    const ys = [...new Set(own.map(r => sessions[r[0]].year))].sort((a, b) => a - b)
    const span = ys.length ? Array.from({ length: ys[ys.length - 1] - ys[0] + 1 }, (_, i) => ys[0] + i) : []
    const mine = sharesByYear(own, span, 15)
    const ref = sharesByYear(all, span, 15)
    const tiles = topicIdx
      .map((t, k) => {
        const share = mine.share[k]
        let peak = -1
        share.forEach((v, j) => {
          if (v !== null && (peak < 0 || v > (share[peak] ?? 0))) peak = j
        })
        const ownTotal = mine.n.reduce((a, v) => a + v, 0)
        const refTotal = ref.n.reduce((a, v) => a + v, 0)
        const lift = ownTotal && refTotal && ref.n[k] ? mine.n[k] / ownTotal / (ref.n[k] / refTotal) : 0
        return { t, n: mine.n[k], share, reference: ref.share[k], peak, lift }
      })
      .filter(r => r.n > 0)
      .sort((a, b) => b.n - a.n)
    return { years: span, rows: tiles }
  }, [own, all])
  if (years.length < 2 || rows.every(r => r.peak < 0)) return null
  return (
    <Section
      title="Themen im Zeitverlauf"
      description={`Anteil jedes Themas an den inhaltlich zugeordneten Wortmeldungen der Fraktion ${name} (Balken) und des ganzen Rats (Linie), je Jahr. Jedes Feld hat seine eigene Skala`}
    >
      <div className="mb-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Dot color={color} />
          {name}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="inline-block h-0.5 w-3 rounded-sm bg-foreground" />
          ganzer Rat
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        {rows.map(r => (
          <div key={r.t} className="flex min-w-0 flex-col gap-1 p-1.5">
            <span className="truncate text-xs font-medium" title={TOPICS[r.t]}>
              {TOPICS[r.t]}
            </span>
            <Spark
              share={r.share}
              reference={r.reference}
              peak={r.peak}
              years={years}
              label={TOPICS[r.t]}
              color={color}
            />
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {nf.format(r.n)} Wortm.
              {r.lift >= 1.3 && r.n >= 10 && <b className="text-foreground"> · {fmtLift(r.lift)}</b>}
            </span>
          </div>
        ))}
      </div>
      <Note className="mt-3">
        Ein Balken je Jahr, {years[0]} bis {years[years.length - 1]}; Jahre mit weniger als 15 zugeordneten
        Wortmeldungen bleiben leer. ×-Wert: so viel häufiger als im ganzen Rat über den ganzen Zeitraum.
      </Note>
    </Section>
  )
}

export function Alliances({ d, f, set }: { d: Filtered; f: Filters; set: SetF }) {
  const { pair, solo, joint } = useMemo(() => {
    const at = new Map(MAIN_PARTIES.map((p, i) => [p, i]))
    const pairs = MAIN_PARTIES.map(() => MAIN_PARTIES.map(() => 0))
    const alone = MAIN_PARTIES.map(() => 0)
    let together = 0
    for (const [, ps] of d.mo) {
      const idx = ps.map(p => at.get(p)).filter((i): i is number => i !== undefined)
      if (ps.length === 1 && idx.length === 1) alone[idx[0]]++
      if (ps.length > 1) together++
      for (const a of idx) for (const b of idx) if (a !== b) pairs[a][b]++
    }
    return { pair: pairs, solo: alone, joint: together }
  }, [d])
  const rows = MAIN_PARTIES.map((p, i) => ({ p, i })).filter(
    ({ i }) => solo[i] + pair[i].reduce((a, v) => a + v, 0) > 0,
  )
  const max = Math.max(1, ...pair.flat())
  const best = rows
    .flatMap(a => rows.filter(b => b.i > a.i).map(b => ({ a: a.p, b: b.p, n: pair[a.i][b.i] })))
    .sort((x, y) => y.n - x.n)[0]
  return (
    <Section
      title="Wer stellt mit wem Anträge?"
      description="Gemeinsame Fraktionsanträge je Paar. Klick auf eine Zelle zeigt nur diese beiden Fraktionen"
    >
      {rows.length < 2 || joint === 0 ? (
        <Note>Keine gemeinsamen Anträge in der aktuellen Auswahl.</Note>
      ) : (
        <>
          <div className="overflow-x-auto">
            <div
              className="grid gap-0.5 text-[10px] [--label:3.75rem] sm:text-[11px] sm:[--label:5rem]"
              style={{ gridTemplateColumns: `var(--label) repeat(${rows.length}, minmax(0, 1fr))` }}
            >
              <div />
              {rows.map(({ p }) => (
                <div key={p} className="flex min-w-0 flex-col items-center gap-1 pb-1 text-muted-foreground">
                  <Dot color={partyColor(p)} className="size-2" />
                  <span className="sr-only max-w-full truncate sm:not-sr-only">{PARTIES[p]}</span>
                </div>
              ))}
              {rows.map(a => [
                <div key={'h' + a.p} className="flex min-w-0 items-center gap-1.5 pr-1 text-xs">
                  <Dot color={partyColor(a.p)} />
                  <span className="truncate">{PARTIES[a.p]}</span>
                </div>,
                ...rows.map(b => {
                  if (a.i === b.i)
                    return (
                      <div
                        key={a.p + '-' + b.p}
                        title={`${PARTIES[a.p]} allein: ${solo[a.i]} Anträge`}
                        className="flex h-8 items-center justify-center rounded border border-dashed text-muted-foreground tabular-nums"
                      >
                        {solo[a.i] || ''}
                      </div>
                    )
                  const n = pair[a.i][b.i]
                  const k = n ? 0.12 + 0.88 * Math.sqrt(n / max) : 0
                  const own = solo[a.i] + pair[a.i].reduce((x, v) => x + v, 0)
                  return (
                    <button
                      key={a.p + '-' + b.p}
                      disabled={!n}
                      onClick={() => set({ ...f, parties: [a.p, b.p] })}
                      title={`${PARTIES[a.p]} + ${PARTIES[b.p]}: ${n} gemeinsame Anträge${n ? ` (${fmtPct(n / Math.max(1, own))} der Anträge mit ${PARTIES[a.p]}-Beteiligung)` : ''}`}
                      className={cn(
                        'flex h-8 items-center justify-center rounded tabular-nums transition-[filter] enabled:hover:brightness-95 disabled:cursor-default',
                        seqInk,
                      )}
                      style={n ? seqCell(k) : { background: 'var(--muted)' }}
                    >
                      {n || ''}
                    </button>
                  )
                }),
              ])}
            </div>
          </div>
          <Note className="mt-3">
            {nf.format(joint)} von {nf.format(d.mo.length)} Anträgen sind gemeinsame Anträge.
            {best && best.n > 0 && (
              <>
                {' '}
                Häufigstes Paar: <b className="text-foreground">{PARTIES[best.a]}</b> und{' '}
                <b className="text-foreground">{PARTIES[best.b]}</b> mit {nf.format(best.n)}.
              </>
            )}{' '}
            Diagonale (gestrichelt): Anträge der Fraktion allein.
          </Note>
        </>
      )}
    </Section>
  )
}
