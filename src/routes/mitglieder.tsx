import { createFileRoute } from '@tanstack/react-router'

import { SITE, meta } from '@/meta'
import { MembersIndex } from '@/pages/MembersIndex'

export const Route = createFileRoute('/mitglieder')({
  head: () => ({
    meta: meta(
      `Mitglieder & Fraktionen · ${SITE}`,
      'Alle Ratsmitglieder und Fraktionen im Rat der Stadt Mönchengladbach seit 2003 mit Wortmeldungen, Themenschwerpunkten und aktiven Jahren.',
    ),
  }),
  component: MembersIndex,
})
