import { createContext, useContext } from 'react'

import { FULL_RANGE, type Filters } from '@/filters'

export const initialFilters: Filters = { ...FULL_RANGE, parties: [], topics: [], gender: null, gremien: [] }

/** dashboard filters live in the root layout, so they survive a visit to a profile page */
export const FiltersContext = createContext<[Filters, (f: Filters) => void] | null>(null)
export function useDashboardFilters() {
  const c = useContext(FiltersContext)
  if (!c) throw new Error('useDashboardFilters outside FiltersContext')
  return c
}
