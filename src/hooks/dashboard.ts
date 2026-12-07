import { createContext, useContext } from 'react'

import { YEARS } from '@/data'
import type { Filters } from '@/filters'

export const initialFilters: Filters = {
  wps: [],
  from: YEARS[0],
  to: YEARS[YEARS.length - 1],
  parties: [],
  member: null,
  topics: [],
  gender: null,
}

/** dashboard filters live in the root layout, so they survive a visit to a profile page */
export const FiltersContext = createContext<[Filters, (f: Filters) => void] | null>(null)
export function useDashboardFilters() {
  const c = useContext(FiltersContext)
  if (!c) throw new Error('useDashboardFilters outside FiltersContext')
  return c
}
