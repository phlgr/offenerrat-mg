import { useSearch, type RegisteredRouter } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

export function useUrlSearch<const From extends keyof RegisteredRouter['routesById']>(
  from: From,
): Partial<ReturnType<typeof useSearch<RegisteredRouter, From>>> {
  const search = useSearch({ from })
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  return hydrated ? search : {}
}
