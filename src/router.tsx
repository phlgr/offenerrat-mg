import { createRouter, parseSearchWith, stringifySearchWith } from '@tanstack/react-router'

import { routeTree } from './routeTree.gen'

const unescapeCommas = (search: string) => search.replace(/%2C/gi, ',')

export function getRouter() {
  return createRouter({
    routeTree,
    basepath: import.meta.env.BASE_URL,
    trailingSlash: 'always',
    scrollRestoration: true,
    defaultPreload: 'intent',
    parseSearch: parseSearchWith(v => v),
    stringifySearch: search => unescapeCommas(stringifySearchWith(String)(search)),
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
