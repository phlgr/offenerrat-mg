import { useEffect } from 'react'
import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { PARTIES, PARTY_SLUGS, people } from '@/data'
import { Dashboard, Layout, NotFound } from '@/App'
import { MembersIndex } from '@/pages/MembersIndex'
import { MemberPage } from '@/pages/MemberPage'
import { PartyPage } from '@/pages/PartyPage'

const useTitle = (t: string) => useEffect(() => { document.title = t }, [t])

const rootRoute = createRootRoute({ component: Layout, notFoundComponent: NotFound })

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Dashboard })

const membersRoute = createRoute({
  getParentRoute: () => rootRoute, path: '/mitglieder',
  component: function Members() { useTitle('Mitglieder & Fraktionen · Ratsmonitor MG'); return <MembersIndex /> },
})

const memberRoute = createRoute({
  getParentRoute: () => rootRoute, path: '/mitglied/$slug',
  component: function Member() {
    const { slug } = memberRoute.useParams()
    const person = people.find(p => p.slug === slug)
    useTitle(person ? `${person.name} · Ratsmonitor MG` : 'Ratsmonitor MG')
    return person ? <MemberPage key={person.slug} person={person} /> : <NotFound />
  },
})

const partyRoute = createRoute({
  getParentRoute: () => rootRoute, path: '/fraktion/$slug',
  component: function Party() {
    const { slug } = partyRoute.useParams()
    const p = PARTY_SLUGS.indexOf(slug)
    useTitle(p >= 0 ? `${PARTIES[p]} · Ratsmonitor MG` : 'Ratsmonitor MG')
    return p >= 0 ? <PartyPage key={p} p={p} /> : <NotFound />
  },
})

// old hash links (#/mitglied/…) keep working; must run before the router reads the URL
if (location.hash.startsWith('#/')) history.replaceState(null, '', location.hash.slice(1))

export const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, membersRoute, memberRoute, partyRoute]),
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
