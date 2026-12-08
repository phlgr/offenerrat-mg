import { useMemo } from 'react'

import { MAIN_PARTIES, PARTIES, TOPICS, partyColor, sessions } from '@/data'
import type { Filtered, Filters } from '@/filters'
import { cn } from '@/lib/utils'
import { fmtPct, nf, substantive } from '@/stats'

import { Dot, Note, Section } from './Shared'

type SetF = (f: Filters) => void
const topicIdx = TOPICS.map((_, i) => i).filter(substantive)
const heat = (k: number) => `color-mix(in oklab, var(--seq1) ${Math.round(k * 100)}%, var(--seq0))`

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
}: {
  share: (number | null)[]
  peak: number
  years: number[]
  label: string
}) {
  const max = Math.max(0.0001, ...share.map(v => v ?? 0))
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
            fill={j === peak ? 'var(--seq1)' : 'color-mix(in oklab, var(--seq1) 45%, var(--seq0))'}
          >
            <title>{`${years[j]}: ${fmtPct(v)}`}</title>
          </rect>
        ),
      )}
    </svg>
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
              className="grid gap-0.5 text-[11px]"
              style={{ gridTemplateColumns: `5rem repeat(${rows.length}, minmax(2.25rem, 1fr))` }}
            >
              <div />
              {rows.map(({ p }) => (
                <div key={p} className="flex flex-col items-center gap-1 pb-1 text-muted-foreground">
                  <Dot color={partyColor(p)} className="size-2" />
                  <span className="max-w-full truncate">{PARTIES[p]}</span>
                </div>
              ))}
              {rows.map(a => [
                <div key={'h' + a.p} className="flex items-center gap-1.5 pr-1 text-xs whitespace-nowrap">
                  <Dot color={partyColor(a.p)} />
                  {PARTIES[a.p]}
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
                      className="flex h-8 items-center justify-center rounded tabular-nums transition-[filter] enabled:hover:brightness-95 disabled:cursor-default"
                      style={{
                        background: n ? heat(k) : 'var(--muted)',
                        color: k > 0.55 ? 'var(--seq-ink)' : 'var(--foreground)',
                      }}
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
