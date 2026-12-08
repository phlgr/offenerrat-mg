import { useSearch, type RegisteredRouter } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/** false while prerendering and during hydration, true afterwards */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )

export function useUrlSearch<const From extends keyof RegisteredRouter['routesById']>(
  from: From,
): Partial<ReturnType<typeof useSearch<RegisteredRouter, From>>> {
  const search = useSearch({ from })
  return useHydrated() ? search : {}
}
