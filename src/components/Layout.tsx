import { HeadContent, Link, Outlet, Scripts, useLocation, useRouter } from '@tanstack/react-router'
import { Landmark, Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { Note, Section } from '@/components/Shared'
import { Button } from '@/components/ui/button'
import type { Filters } from '@/filters'
import { FiltersContext, initialFilters } from '@/hooks/dashboard'
import { themeScript, useTheme, type Theme } from '@/hooks/theme'
import { cn } from '@/lib/utils'

const THEME_NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }
const THEME_LABEL: Record<Theme, string> = { system: 'Design: System', light: 'Design: Hell', dark: 'Design: Dunkel' }

function ThemeToggle() {
  const [theme, setTheme] = useTheme()
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={() => setTheme(THEME_NEXT[theme])}
      title={THEME_LABEL[theme]}
      aria-label={THEME_LABEL[theme]}
    >
      <Icon />
    </Button>
  )
}

function NavLink({ to, active, children }: { to: '/' | '/mitglieder'; active: boolean; children: ReactNode }) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className={cn('text-muted-foreground', active && 'bg-muted text-foreground')}
    >
      <Link to={to} aria-current={active ? 'page' : undefined}>
        {children}
      </Link>
    </Button>
  )
}

export function Layout() {
  const [f, setF] = useState<Filters>(initialFilters)
  const path = useLocation({ select: l => l.pathname })
  const membersActive = /^\/(mitglieder|mitglied|fraktion)(\/|$)/.test(path)
  // old hash links (#/mitglied/…) from the previous version keep working
  const router = useRouter()
  useEffect(() => {
    if (location.hash.startsWith('#/')) router.history.replace(location.hash.slice(1))
  }, [router])
  return (
    <FiltersContext.Provider value={[f, setF]}>
      <div className="min-h-svh">
        <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <nav className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
            <Link to="/" className="mr-auto flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Landmark className="size-4" />
              </span>
              <span className="hidden sm:inline">Ratsmonitor Mönchengladbach</span>
              <span className="sm:hidden">Ratsmonitor MG</span>
            </Link>
            <NavLink to="/" active={path === '/'}>
              Übersicht
            </NavLink>
            <NavLink to="/mitglieder" active={membersActive}>
              <span className="hidden sm:inline">Mitglieder &amp; Fraktionen</span>
              <span className="sm:hidden">Mitglieder</span>
            </NavLink>
            <ThemeToggle />
          </nav>
        </header>
        <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-6 pb-16">
          <Outlet />
        </main>
      </div>
    </FiltersContext.Provider>
  )
}

export function NotFound() {
  return (
    <Section title="Seite nicht gefunden">
      <Note>
        Diese Seite, Person oder Fraktion gibt es in den Daten nicht.{' '}
        <Link className="font-medium text-foreground underline underline-offset-4" to="/mitglieder">
          Zur Übersicht aller Mitglieder
        </Link>
      </Note>
    </Section>
  )
}

/** the HTML document around every page (rendered on the server / at build time) */
export function RootDocument({ children }: { children: ReactNode }) {
  return (
    // the theme script may add class="dark" before React hydrates
    <html lang="de" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
