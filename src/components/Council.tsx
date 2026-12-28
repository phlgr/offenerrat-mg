import { Link } from '@tanstack/react-router'
import { memo, useState } from 'react'

import {
  PARTIES,
  RAT_INDEX,
  WP_LABEL,
  WPS,
  OTHER_PARTY,
  council,
  members,
  partyColor,
  people,
  sessions,
  speech,
  type Seat,
} from '@/data'
import { R1, SEAT_R, W, layout } from '@/lib/seats'
import { cn, edgeOf } from '@/lib/utils'
import { fmtPct, nf } from '@/stats'
import { personLink } from '@/ui'

import { Dot, Note, Section } from './Shared'

const SEATING = ['Linke', 'SPD', 'Grüne', 'Volt', 'FDP', 'CDU', 'AfD', 'FWG', 'Piraten', 'Andere']
const ORDER = SEATING.map(name => PARTIES.indexOf(name))
const CURRENT_WP = WPS[WPS.length - 1]

const spokeBefore = new Set<number>()
for (const [s, m] of speech) if (sessions[s].wp !== CURRENT_WP) spokeBefore.add(m)
const noSpeechBefore = (seat: Seat) => seat.person === null || !people[seat.person].ids.some(id => spokeBefore.has(id))

const mayor = council.find(s => s.role === 'Oberbürgermeister')
const seated = council
  .filter(s => s !== mayor)
  .sort((a, b) => ORDER.indexOf(a.party) - ORDER.indexOf(b.party) || a.name.localeCompare(b.name, 'de'))
const pts = layout(seated.length)
const byParty = ORDER.map(p => ({ p, n: seated.filter(s => s.party === p).length })).filter(r => r.n > 0)
const ratSpeech = PARTIES.map(() => 0)
for (const [s, m] of speech)
  if (sessions[s].wp === CURRENT_WP && sessions[s].gremium === RAT_INDEX) ratSpeech[members[m].party]++
const ratSpeechTotal = ratSpeech.reduce((a, n) => a + n, 0)
const newcomers = council.filter(noSpeechBefore).length
const votes = council.length
const majority = Math.floor(votes / 2) + 1

function SeatMark({ seat, x, y, onHover }: { seat: Seat; x: number; y: number; onHover: (s: Seat | null) => void }) {
  const fresh = noSpeechBefore(seat)
  const color = seat.party < 0 ? 'var(--foreground)' : partyColor(seat.party)
  const label = `${seat.name}${seat.party >= 0 ? `, ${PARTIES[seat.party]}` : ''} · ${seat.role}${fresh ? ' · neu' : ''}`
  const edge = edgeOf(color)
  // the mayor has no party here: a diamond, because the CDU's color is as dark as the foreground
  const mark =
    seat.party < 0 ? (
      <path
        d={`M${x} ${y - SEAT_R - 2}l${SEAT_R + 2} ${SEAT_R + 2}l${-SEAT_R - 2} ${SEAT_R + 2}l${-SEAT_R - 2} ${-SEAT_R - 2}z`}
        fill={fresh ? 'var(--card)' : color}
        stroke={color}
        strokeWidth={fresh ? 2 : 0}
      />
    ) : (
      <>
        <circle cx={x} cy={y} r={SEAT_R - 0.5} fill={color} stroke={edge} />
        {fresh && <circle cx={x} cy={y} r={SEAT_R - 2.5} fill="var(--card)" />}
      </>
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
        {mark}
      </g>
    )
  return (
    <Link
      {...personLink(seat.person)}
      aria-label={label}
      className="outline-none [&:focus-visible>:nth-child(2)]:stroke-foreground [&:focus-visible>:nth-child(2)]:stroke-3"
      {...events}
    >
      <title>{label}</title>
      {mark}
    </Link>
  )
}

export const Council = memo(function Council() {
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
                  {noSpeechBefore(hover) && ' · neu'}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Punkt antippen oder überfahren</span>
            )}
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="pb-1.5 text-left font-normal">Fraktion</th>
                <th className="pb-1.5 text-right font-normal">Sitze</th>
                <th className="pb-1.5 text-right font-normal">Sitzanteil</th>
                <th className="pb-1.5 text-right font-normal">Redeanteil</th>
              </tr>
            </thead>
            <tbody>
              {byParty.map(({ p, n }) => {
                const seatShare = n / votes
                const talkShare = ratSpeechTotal ? ratSpeech[p] / ratSpeechTotal : 0
                const ratio = seatShare ? talkShare / seatShare : 0
                return (
                  <tr key={p}>
                    <td className="py-0.5">
                      <span className="flex items-center gap-2">
                        <Dot color={partyColor(p)} />
                        {p === OTHER_PARTY ? 'Fraktionslos' : PARTIES[p]}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{n}</td>
                    <td className="text-right text-muted-foreground tabular-nums">{fmtPct(seatShare)}</td>
                    <td
                      className={cn(
                        'text-right tabular-nums',
                        ratio >= 1.5 || (ratio <= 0.67 && n >= 3) ? 'font-semibold' : 'text-muted-foreground',
                      )}
                    >
                      {ratSpeechTotal ? fmtPct(talkShare) : '–'}
                    </td>
                  </tr>
                )
              })}
              {mayor && (
                <tr>
                  <td className="py-0.5">
                    <span className="flex items-center gap-2">
                      <Dot color="var(--foreground)" className="scale-90 rotate-45 rounded-none" />
                      Oberbürgermeister
                    </span>
                  </td>
                  <td className="text-right tabular-nums">1</td>
                  <td className="text-right text-muted-foreground tabular-nums">{fmtPct(1 / votes)}</td>
                  <td className="text-right text-muted-foreground">–</td>
                </tr>
              )}
            </tbody>
          </table>
          <Note>
            Redeanteil: Anteil an den {nf.format(ratSpeechTotal)} Wortmeldungen in Ratssitzungen dieser Wahlperiode.
            Fett: mindestens anderthalbmal oder höchstens zwei Drittel so viel, wie die Sitze erwarten ließen.
          </Note>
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
})
