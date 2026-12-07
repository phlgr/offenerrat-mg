import { createRouter, parseSearchWith, stringifySearchWith } from '@tanstack/react-router'

import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    basepath: import.meta.env.BASE_URL,
    scrollRestoration: true,
    defaultPreload: 'intent',
    // all search params are plain strings: no JSON quoting, and lists stay readable as a,b,c
    parseSearch: parseSearchWith(v => v),
    stringifySearch: search => stringifySearchWith(String)(search).replace(/%2C/gi, ','),
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
