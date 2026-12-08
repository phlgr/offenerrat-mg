import { createFileRoute } from '@tanstack/react-router'

import { SITE, meta } from '@/meta'
import { Methodik } from '@/pages/Methodik'

export const Route = createFileRoute('/methodik')({
  head: () => ({
    meta: meta(
      `Methodik · ${SITE}`,
      'Wie Offener Rat Mönchengladbach in den öffentlichen Niederschriften Redner, Fraktionen, Themen, Anträge, Abstimmungen und Störfeuer erkennt. Alle Regeln, mit Beispielen und ihren Grenzen.',
    ),
  }),
  component: Methodik,
})
