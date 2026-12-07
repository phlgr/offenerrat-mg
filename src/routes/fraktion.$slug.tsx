import { createFileRoute, notFound } from '@tanstack/react-router'

import { PARTY_SLUGS } from '@/data'
import { partyMeta } from '@/meta'
import { PartyPage } from '@/pages/PartyPage'

export const Route = createFileRoute('/fraktion/$slug')({
  loader: ({ params }) => {
    const p = PARTY_SLUGS.indexOf(params.slug)
    if (p < 0) throw notFound()
    return { p }
  },
  head: ({ loaderData }) => ({ meta: loaderData ? partyMeta(loaderData.p) : [] }),
  component: function Party() {
    const { p } = Route.useLoaderData()
    return <PartyPage key={p} p={p} />
  },
})
