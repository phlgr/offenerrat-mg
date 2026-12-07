import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark' | 'system'
const KEY = 'theme'
const mq = () => window.matchMedia('(prefers-color-scheme: dark)')

function read(): Theme {
  try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system' } catch { return 'system' }
}
function apply(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && mq().matches))
}
/** call once before the first render, so there is no light flash in dark mode */
export const initTheme = () => apply(read())

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(read)
  useEffect(() => {
    apply(theme)
    try { if (theme === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme) } catch { /* private mode */ }
    if (theme !== 'system') return
    const m = mq(); const on = () => apply('system')
    m.addEventListener('change', on); return () => m.removeEventListener('change', on)
  }, [theme])
  return [theme, setTheme] as const
}
