import { createRootRoute } from '@tanstack/react-router'

import { Layout, NotFound, RootDocument } from '@/components/Layout'
import { sessions } from '@/data'
import { SITE, meta } from '@/meta'

import appCss from '@/index.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ...meta(
        SITE,
        `Interaktive Auswertung von ${sessions.length} Sitzungen des Rats und seiner Ausschüsse in Mönchengladbach (2003–2026): Wortmeldungen, Themen, Anträge, Abstimmungen und Störfeuer je Fraktion, Ratsmitglied und sachkundiger Bürger*in.`,
      ),
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  shellComponent: RootDocument,
  component: Layout,
  notFoundComponent: NotFound,
})
