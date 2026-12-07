import { createFileRoute } from '@tanstack/react-router'

import { SITE, meta } from '@/meta'
import { MembersIndex } from '@/pages/MembersIndex'

export const Route = createFileRoute('/mitglieder')({
  head: () => ({
    meta: meta(
      `Mitglieder & Fraktionen · ${SITE}`,
      'Alle Ratsmitglieder, sachkundigen Bürger*innen und Fraktionen in Rat und Ausschüssen der Stadt Mönchengladbach seit 2003 mit Wortmeldungen, Themenschwerpunkten und aktiven Jahren.',
    ),
  }),
  component: MembersIndex,
})
