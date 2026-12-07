import { createFileRoute } from '@tanstack/react-router'

import { SITE, meta } from '@/meta'
import { MembersIndex } from '@/pages/MembersIndex'

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

export const Route = createFileRoute('/mitglieder')({
  validateSearch: (s: Record<string, unknown>): { suche?: string; partei?: string; rolle?: string; wp?: string } => ({
    suche: str(s.suche),
    partei: str(s.partei),
    rolle: str(s.rolle),
    wp: str(s.wp),
  }),
  head: () => ({
    meta: meta(
      `Mitglieder & Fraktionen · ${SITE}`,
      'Alle Ratsmitglieder, sachkundigen Bürger*innen und Fraktionen in Rat und Ausschüssen der Stadt Mönchengladbach seit 2003 mit Wortmeldungen, Themenschwerpunkten und aktiven Jahren.',
    ),
  }),
  component: MembersIndex,
})
