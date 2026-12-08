import { createFileRoute } from '@tanstack/react-router'

import { motions } from '@/data'
import { SITE, meta } from '@/meta'
import { Antraege, type AntraegeSearch } from '@/pages/Antraege'
import { nf } from '@/stats'

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

export const Route = createFileRoute('/antraege')({
  validateSearch: (s: Record<string, unknown>): AntraegeSearch => ({
    suche: str(s.suche),
    ergebnis: str(s.ergebnis),
  }),
  head: () => ({
    meta: meta(
      `Anträge · ${SITE}`,
      `Alle ${nf.format(motions.length)} Fraktionsanträge in Rat und Ausschüssen der Stadt Mönchengladbach seit 2003: amtlicher Titel, antragstellende Fraktionen, Thema, Ergebnis und Vorlage.`,
    ),
  }),
  component: Antraege,
})
