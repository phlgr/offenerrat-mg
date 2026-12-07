import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark' | 'system'
const KEY = 'theme'
const mq = () => window.matchMedia('(prefers-color-scheme: dark)')

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}
function apply(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && mq().matches))
}

/** inline script for <head>: sets the class before first paint, so dark mode doesn't flash */
export const themeScript = `try{var t=localStorage.getItem('${KEY}');if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`

export function useTheme() {
  // the server doesn't know the stored theme: start with 'system' and read it after hydration
  const [theme, setTheme] = useState<Theme>('system')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- stored theme is only readable after hydration
    setTheme(read())
    setReady(true)
  }, [])
  useEffect(() => {
    if (!ready) return
    apply(theme)
    try {
      if (theme === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, theme)
    } catch {
      /* private mode */
    }
    if (theme !== 'system') return
    const m = mq()
    const on = () => apply('system')
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [theme, ready])
  return [theme, setTheme] as const
}
