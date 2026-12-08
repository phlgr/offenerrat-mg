import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/** false while React hydrates prerendered HTML, true afterwards and on every client-side render.
 * The build prerenders pages without a query string, so anything read from the URL's search params must wait
 * for this, or a shared link like /?fraktion=spd fails hydration and React re-renders the whole page. */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
