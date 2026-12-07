import { createFileRoute } from '@tanstack/react-router'

import { SITE, meta } from '@/meta'
import { Methodik } from '@/pages/Methodik'

export const Route = createFileRoute('/methodik')({
  head: () => ({
    meta: meta(
      `Methodik · ${SITE}`,
      'Wie der Ratsmonitor Mönchengladbach die öffentlichen Niederschriften aus dem Ratsinformationssystem lädt und auswertet: Redner, Fraktionen, Themen, Anträge, Abstimmungen und Störfeuer – alle Regeln und ihre Grenzen.',
    ),
  }),
  component: Methodik,
})
