import { Link } from '@tanstack/react-router'
import { Fragment, memo } from 'react'

import { OTHER_PARTY, PARTIES, council, partyColor, people } from '@/data'
import { partySwitches } from '@/stats'
import { personLink } from '@/ui'

import { Dot, Note, Section } from './Shared'

const SWITCHES = partySwitches()
const seatOf = new Map(council.filter(s => s.person !== null).map(s => [s.person!, s]))
const years = (from: string, to: string) =>
  from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : `${from.slice(0, 4)}–${to.slice(0, 4)}`

export const PartySwitches = memo(function PartySwitches() {
  if (!SWITCHES.length) return null
  return (
    <Section
      title="Fraktionswechsel"
      description="Personen, die in den Niederschriften nacheinander für verschiedene Fraktionen sprechen. Neueste Wechsel zuerst"
    >
      <ul className="flex flex-col divide-y">
        {SWITCHES.map(({ person, spells }) => {
          const seat = seatOf.get(person)
          const last = spells[spells.length - 1].party
          return (
            <li
              key={person}
              className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4"
            >
              <Link
                {...personLink(person)}
                className="font-medium underline-offset-4 hover:underline sm:w-48 sm:shrink-0"
              >
                {people[person].name}
              </Link>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                {spells.map((s, i) => (
                  <Fragment key={s.from}>
                    {i > 0 && (
                      <span aria-label="danach" className="text-muted-foreground">
                        →
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Dot color={partyColor(s.party)} />
                      {PARTIES[s.party]}
                      <span className="text-xs text-muted-foreground tabular-nums">{years(s.from, s.to)}</span>
                    </span>
                  </Fragment>
                ))}
                {seat && seat.party !== last && (
                  <>
                    <span aria-label="danach" className="text-muted-foreground">
                      →
                    </span>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Dot color={partyColor(seat.party)} />
                      {seat.party === OTHER_PARTY ? 'fraktionslos' : PARTIES[seat.party]}
                      <span className="text-xs text-muted-foreground">heute, laut RIS</span>
                    </span>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <Note className="mt-3">
        Jahre: erste und letzte Wortmeldung unter der jeweiligen Fraktion. Gezählt wird ein Abschnitt erst ab
        Wortmeldungen in zwei Sitzungen, weil eine einzelne abweichende Nennung meist ein Fehler im Protokoll oder in
        der Auswertung ist. „Andere“ fasst Kleinstgruppen und Fraktionslose zusammen.{' '}
        <Link to="/methodik/" hash="fraktion" className="font-medium text-foreground underline underline-offset-4">
          Mehr in der Methodik
        </Link>
      </Note>
    </Section>
  )
})
