import { createRootRoute } from '@tanstack/react-router'

import { Layout, NotFound, RootDocument } from '@/components/Layout'
import { sessions } from '@/data'
import { SITE, meta } from '@/meta'

import appCss from '@/index.css?url'

/** self-hosted Rybbit analytics (data.gartz.dev), only loaded in production builds */
const RYBBIT_SCRIPT = 'https://data.gartz.dev/api/script.js?siteId=facb82694726'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ...meta(
        SITE,
        `Interaktive Auswertung von ${sessions.length} Ratssitzungen in Mönchengladbach (2003–2026): Wortmeldungen, Themen, Anträge, Abstimmungen und Störfeuer je Fraktion und Ratsmitglied.`,
      ),
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
    // Rybbit tracks client-side navigations itself, so one tag in the shell covers every route
    scripts: import.meta.env.PROD ? [{ src: RYBBIT_SCRIPT, defer: true }] : [],
  }),
  shellComponent: RootDocument,
  component: Layout,
  notFoundComponent: NotFound,
})
