import { createRootRoute, retainSearchParams } from '@tanstack/react-router'

import { Layout, NotFound, RootDocument } from '@/components/Layout'
import { sessions } from '@/data'
import { FILTER_KEYS, validateFilterSearch } from '@/filters'
import { SITE, meta } from '@/meta'

import appCss from '@/index.css?url'

const RYBBIT_SCRIPT = 'https://data.gartz.dev/api/script.js?siteId=facb82694726'

export const Route = createRootRoute({
  validateSearch: validateFilterSearch,
  search: { middlewares: [retainSearchParams([...FILTER_KEYS])] },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ...meta(
        SITE,
        `Wer im Rat Mönchengladbach wie oft spricht, zu welchen Themen und mit welchen Anträgen, je Fraktion und Person. Ausgewertet aus den öffentlichen Niederschriften von ${sessions.length} Sitzungen des Rats und seiner Ausschüsse seit 2003.`,
      ),
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: `${import.meta.env.BASE_URL}favicon.svg` },
    ],
    // Rybbit tracks client-side navigations itself, so one tag in the shell covers every route
    scripts: import.meta.env.PROD ? [{ src: RYBBIT_SCRIPT, defer: true }] : [],
  }),
  shellComponent: RootDocument,
  component: Layout,
  notFoundComponent: NotFound,
})
