import { createFileRoute, notFound } from '@tanstack/react-router'

import { people } from '@/data'
import { memberMeta } from '@/meta'
import { MemberPage } from '@/pages/MemberPage'

export const Route = createFileRoute('/mitglied/$slug')({
  loader: ({ params }) => {
    const pi = people.findIndex(p => p.slug === params.slug)
    if (pi < 0) throw notFound()
    return { pi }
  },
  head: ({ loaderData }) => ({ meta: loaderData ? memberMeta(people[loaderData.pi]) : [] }),
  component: function Member() {
    const { pi } = Route.useLoaderData()
    return <MemberPage key={pi} person={people[pi]} />
  },
})
