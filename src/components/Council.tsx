import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { PARTIES, WP_LABEL, WPS, council, partyColor, people, sessions, speech, type Seat } from '@/data'
import { nf } from '@/stats'

import { Dot, Note, Section } from './Shared'

// left to right as the Fraktionen usually sit; Fraktionslose ("Andere") at the end
const ORDER = [3, 0, 2, 8, 4, 1, 5, 6, 7, 9]
const CURRENT_WP = WPS[WPS.length - 1]
const W = 360
const R0 = 70
const R1 = 170
const ROWS = 5
const SEAT_R = 7

// whoever had no Wortmeldung before the current Wahlperiode is new on the floor (or was silent before)
const spokeBefore = new Set<number>()
for (const [s, m] of speech) if (sessions[s].wp !== CURRENT_WP) spokeBefore.add(m)
const isNew = (seat: Seat) => seat.person === null || !people[seat.person].ids.some(id => spokeBefore.has(id))

/** Seats on concentric arcs, more on the longer outer rows, sorted left to right so that each Fraktion fills a wedge. */
function layout(n: number) {
  const radii = Array.from({ length: ROWS }, (_, i) => R0 + ((R1 - R0) * i) / (ROWS - 1))
  const sum = radii.reduce((a, r) => a + r, 0)
  const counts = radii.map(r => Math.round((n * r) / sum))
  counts[ROWS - 1] += n - counts.reduce((a, c) => a + c, 0)
  const pts = radii.flatMap((r, i) =>
    Array.from({ length: counts[i] }, (_, j) => {
      const a = Math.PI - (Math.PI * j) / (counts[i] - 1)
      return { a, r, x: W / 2 + r * Math.cos(a), y: R1 + SEAT_R + 2 - r * Math.sin(a) }
    }),
  )
  return pts.sort((p, q) => q.a - p.a || p.r - q.r)
}

const mayor = council.find(s => s.role === 'Oberbürgermeister')
const seated = council
  .filter(s => s !== mayor)
  .sort((a, b) => ORDER.indexOf(a.party) - ORDER.indexOf(b.party) || a.name.localeCompare(b.name, 'de'))
const pts = layout(seated.length)
const byParty = ORDER.map(p => ({ p, n: seated.filter(s => s.party === p).length })).filter(r => r.n > 0)
const newcomers = council.filter(isNew).length
const votes = council.length
const majority = Math.floor(votes / 2) + 1

function SeatMark({ seat, x, y, onHover }: { seat: Seat; x: number; y: number; onHover: (s: Seat | null) => void }) {
  const fresh = isNew(seat)
  const color = seat.party < 0 ? 'var(--foreground)' : partyColor(seat.party)
  const label = `${seat.name}${seat.party >= 0 ? `, ${PARTIES[seat.party]}` : ''} · ${seat.role}${fresh ? ' · neu' : ''}`
  const circle = (
    <circle
      cx={x}
      cy={y}
      r={fresh ? SEAT_R - 1 : SEAT_R}
      fill={fresh ? 'var(--card)' : color}
      stroke={color}
      strokeWidth={fresh ? 2 : 0}
    />
  )
  const events = {
    onMouseEnter: () => onHover(seat),
    onMouseLeave: () => onHover(null),
    onFocus: () => onHover(seat),
    onBlur: () => onHover(null),
  }
  if (seat.person === null)
    return (
      <g {...events} tabIndex={0} aria-label={label} role="img">
        <title>{label}</title>
        {circle}
      </g>
    )
  return (
    <Link
      to="/mitglied/$slug"
      params={{ slug: people[seat.person].slug }}
      aria-label={label}
      className="outline-none [&:focus-visible>circle]:stroke-foreground [&:focus-visible>circle]:stroke-3"
      {...events}
    >
      <title>{label}</title>
      {circle}
    </Link>
  )
}

export function Council() {
  const [hover, setHover] = useState<Seat | null>(null)
  if (!seated.length) return null
  return (
    <Section
      title="Der Rat heute"
      description={`Sitzverteilung in der Wahlperiode ${WP_LABEL[CURRENT_WP]}, laut Ratsinformationssystem. Jeder Punkt ist ein Sitz und führt zum Profil.`}
    >
      <div className="grid items-center gap-x-8 gap-y-4 md:grid-cols-[minmax(0,24rem)_minmax(0,28rem)]">
        <div>
          <svg viewBox={`0 0 ${W} ${R1 + SEAT_R * 2 + 4}`} className="w-full" role="group" aria-label="Sitzverteilung">
            {seated.map((s, i) => (
              <SeatMark key={s.name} seat={s} x={pts[i].x} y={pts[i].y} onHover={setHover} />
            ))}
            {mayor && <SeatMark seat={mayor} x={W / 2} y={R1 + SEAT_R + 2} onHover={setHover} />}
            <text
              x={W / 2}
              y={R1 - 22}
              textAnchor="middle"
              className="fill-foreground text-[26px] font-semibold tabular-nums"
            >
              {votes}
            </text>
            <text x={W / 2} y={R1 - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
              Mehrheit ab {majority}
            </text>
          </svg>
          <p className="h-5 truncate text-center text-xs sm:text-sm" aria-live="polite">
            {hover ? (
              <>
                <span className="font-medium">{hover.name}</span>
                <span className="text-muted-foreground">
                  {hover.party >= 0 && ` · ${PARTIES[hover.party]}`}
                  {hover.role !== 'Ratsmitglied' && ` · ${hover.role}`}
                  {isNew(hover) && ' · neu'}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Punkt antippen oder überfahren</span>
            )}
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            {byParty.map(({ p, n }) => (
              <li key={p} className="flex items-center gap-2">
                <Dot color={partyColor(p)} />
                <span className="min-w-0 flex-1 truncate">{p === 9 ? 'Fraktionslos' : PARTIES[p]}</span>
                <span className="text-muted-foreground tabular-nums">{n}</span>
              </li>
            ))}
            {mayor && (
              <li className="flex items-center gap-2">
                <Dot color="var(--foreground)" />
                <span className="min-w-0 flex-1 truncate">Oberbürgerm.</span>
                <span className="text-muted-foreground tabular-nums">1</span>
              </li>
            )}
          </ul>
          <Note className="flex items-center gap-2">
            <i aria-hidden className="inline-block size-2.5 shrink-0 rounded-full border-2 border-muted-foreground" />
            <span>
              Hohl: <b className="text-foreground">{nf.format(newcomers)}</b> von {votes} hatten vor dieser Wahlperiode
              keine Wortmeldung in Rat oder Ausschüssen, sind also neu oder waren bisher still.
            </span>
          </Note>
          <Note>Der Oberbürgermeister (Mitte) stimmt im Rat mit, die Bürgermeister sitzen in ihren Fraktionen.</Note>
        </div>
      </div>
    </Section>
  )
}
