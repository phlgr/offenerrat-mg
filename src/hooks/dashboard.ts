import { useNavigate, useSearch } from '@tanstack/react-router'
import { useCallback, useMemo } from 'react'

import { decodeFilters, encodeFilters, type Filters } from '@/filters'

export function useDashboardFilters(): [Filters, (f: Filters) => void] {
  const s = useSearch({ from: '__root__' })
  const f = useMemo(
    () =>
      decodeFilters({
        von: s.von,
        bis: s.bis,
        fraktion: s.fraktion,
        thema: s.thema,
        geschlecht: s.geschlecht,
        gremium: s.gremium,
      }),
    [s.von, s.bis, s.fraktion, s.thema, s.geschlecht, s.gremium],
  )
  const navigate = useNavigate()
  const set = useCallback(
    (next: Filters) =>
      void navigate({
        to: '.',
        search: prev => ({ ...prev, ...encodeFilters(next) }),
        replace: true,
        resetScroll: false,
      }),
    [navigate],
  )
  return [f, set]
}
