import { useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { MAIN_PARTIES, PARTIES, PARTY_SLUGS, members, partyColor, people, slug, speech } from '@/data'
import { cn } from '@/lib/utils'
import { nf } from '@/stats'

import { Dot } from './Shared'

type Hit = { key: string; label: string; hint: string; color: string; go: () => void; words: string[]; rank: number }

const LIMIT = 8

/** Matches every typed word against the start of a word in the name, umlaut-insensitive (slug() folds ä → ae). */
function matches(hit: Hit, needles: string[]) {
  return needles.every(n => hit.words.some(w => w.startsWith(n)))
}

function useIndex(open: boolean) {
  const navigate = useNavigate()
  return useMemo(() => {
    if (!open) return []
    const count = people.map(() => 0)
    const personOfMember: number[] = []
    people.forEach((p, i) => p.ids.forEach(id => (personOfMember[id] = i)))
    for (const [, m] of speech) count[personOfMember[m]]++
    const hits: Hit[] = [
      ...MAIN_PARTIES.map(p => ({
        key: `p${p}`,
        label: PARTIES[p],
        hint: 'Fraktion',
        color: partyColor(p),
        go: () => void navigate({ to: '/fraktion/$slug', params: { slug: PARTY_SLUGS[p] } }),
        words: slug(PARTIES[p]).split('-'),
        rank: Number.MAX_SAFE_INTEGER,
      })),
      ...people.map((p, i) => {
        const last = members[p.ids[p.ids.length - 1]]
        return {
          key: p.slug,
          label: p.name,
          hint: `${PARTIES[last.party]}${last.sb ? ' · sB' : ''} · ${nf.format(count[i])} Wortm.`,
          color: partyColor(last.party),
          go: () => void navigate({ to: '/mitglied/$slug', params: { slug: p.slug } }),
          words: p.slug.split('-'),
          rank: count[i],
        }
      }),
    ]
    return hits.sort((a, b) => b.rank - a.rank)
  }, [open, navigate])
}

export function QuickSearch() {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const index = useIndex(open)
  const listId = useId()
  const needles = slug(q).split('-').filter(Boolean)
  const results = (needles.length ? index.filter(h => matches(h, needles)) : index).slice(0, LIMIT)

  const show = () => {
    setQ('')
    setActive(0)
    setOpen(true)
    dialog.current?.showModal()
  }
  const close = () => dialog.current?.close()
  const pick = (h: Hit | undefined) => {
    if (!h) return
    close()
    h.go()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        trigger.current?.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="icon-sm"
        onClick={show}
        title="Suchen (⌘K oder /)"
        aria-label="Personen und Fraktionen suchen"
      >
        <Search />
      </Button>
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- backdrop click closes; Esc does that for the keyboard */}
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={e => e.target === dialog.current && close()}
        aria-label="Suche"
        className="m-auto mt-[12vh] w-[min(32rem,calc(100vw-2rem))] rounded-xl border bg-popover p-0 text-popover-foreground shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
      >
        {open && (
          <div className="flex flex-col">
            <div className="flex items-center gap-2 border-b px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={q}
                onChange={e => {
                  setQ(e.target.value)
                  setActive(0)
                }}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault()
                    const step = e.key === 'ArrowDown' ? 1 : -1
                    setActive(a => (a + step + results.length) % Math.max(1, results.length))
                  } else if (e.key === 'Enter') {
                    e.preventDefault()
                    pick(results[active])
                  }
                }}
                placeholder="Name oder Fraktion …"
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-activedescendant={results[active] ? `${listId}-${results[active].key}` : undefined}
                aria-label="Name oder Fraktion"
                className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
              <kbd className="hidden rounded border px-1.5 text-[10px] text-muted-foreground sm:inline">Esc</kbd>
            </div>
            <div id={listId} role="listbox" aria-label="Treffer" className="max-h-[50vh] overflow-y-auto p-1.5">
              {results.map((h, i) => (
                <div
                  key={h.key}
                  id={`${listId}-${h.key}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => pick(h)}
                  onKeyDown={e => e.key === 'Enter' && pick(h)}
                  tabIndex={-1}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm',
                    i === active && 'bg-muted',
                  )}
                >
                  <Dot color={h.color} />
                  <span className="min-w-0 flex-1 truncate font-medium">{h.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{h.hint}</span>
                </div>
              ))}
              {!results.length && (
                <p className="px-2.5 py-6 text-center text-sm text-muted-foreground">Keine Treffer</p>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
