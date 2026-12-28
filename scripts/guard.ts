/** Compares freshly built records with the published ones and decides whether the automatic import may publish them.
 * It sees missing data and implausible counts, not wrong readings with plausible counts, such as a speech credited to
 * someone the minutes only name. */
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'

import type { FetchReport } from './fetch.ts'
import { GREMIEN, RAT } from './gremien.ts'

type SessionRecord = { id: string; d: string; g: number; prot: boolean; pdf: string | null; words?: number }
/** the parts of work/records.json the guard reads; each row starts with its session's id */
export type Records = {
  sessions: SessionRecord[]
  speech: [sid: string, name: string, party: string, ...rest: unknown[]][]
  motions: [sid: string, ...rest: unknown[]][]
  votes: [sid: string, ...rest: unknown[]][]
  disrupt: [sid: string, ...rest: unknown[]][]
  council: unknown[]
}
export type Verdict = {
  /** what is new, for the commit message and the summary */
  changes: string[]
  /** suspicious: nothing is published until someone accepts exactly these */
  holds: string[]
  /** single documents the RIS did not deliver: the rest is published, the next run tries them again */
  warnings: string[]
}

const KINDS = [
  ['speech', 'Wortmeldungen'],
  ['votes', 'Abstimmungen'],
  ['motions', 'Anträge'],
  ['disrupt', 'Störfeuer-Ereignisse'],
] as const

// Minutes with fewer words are scans without text or broken files. Of 1,122 minutes since 2003, 19 are shorter
const MIN_WORDS = 100
// committee minutes longer than this without a vote or a speech: 3 of 1,122
const LONG_WORDS = 2000
// new minutes with this many times the highest count so far were probably parsed wrongly
const MAX_RATIO = 1.5
// a corrected version of the minutes may lose this share, more looks like an incomplete file
const MAX_LOSS = 0.2
// New attendance lists change how some names in older minutes are resolved. Replaying mid-2023 to 2026 month by month,
// that moved 0 to 8 speeches, and once 56
const MAX_REASSIGNED = 25
const MAX_COUNCIL_CHANGE = 0.1

const count = (rows: readonly (readonly unknown[])[]): Map<unknown, number> => {
  const out = new Map<unknown, number>()
  for (const [sid] of rows) out.set(sid, (out.get(sid) ?? 0) + 1)
  return out
}

const label = (s: SessionRecord): string =>
  `${GREMIEN.get(s.g) ?? s.g} ${s.d.split('-').reverse().join('.')} (${s.id.split('_').at(-1)})`

export function judge(old: Records, next: Records, report: FetchReport): Verdict {
  const changes: string[] = []
  const holds = report.failed.map(g => `${GREMIEN.get(g) ?? g}: Abruf aus dem Ratsinformationssystem fehlgeschlagen`)
  const after = new Map(next.sessions.map(s => [s.id, s]))
  const known = new Set(old.sessions.map(s => s.id))
  const counts = KINDS.map(([k, name]) => ({ name, old: count(old[k]), next: count(next[k]) }))

  const added = next.sessions.filter(s => !known.has(s.id))
  if (added.length) changes.push(`${added.length} neue Sitzungstermine`)

  const same = new Set<string>()
  const fresh = added.filter(s => s.prot)
  for (const a of old.sessions) {
    const b = after.get(a.id)
    if (!b) {
      // a planned meeting without minutes may be cancelled
      if (a.prot) holds.push(`${label(a)}: Sitzung verschwunden`)
      continue
    }
    if (!a.prot) {
      if (b.prot) fresh.push(b)
      continue
    }
    if (!b.prot || !b.pdf) {
      holds.push(`${label(a)}: Niederschrift verschwunden`)
      continue
    }
    const replaced = a.pdf !== b.pdf
    if (replaced) changes.push(`${label(b)}: Niederschrift neu veröffentlicht`)
    else same.add(a.id)
    const lost = [
      { name: 'Wörter', from: a.words ?? 0, to: b.words ?? 0 },
      ...counts.map(c => ({ name: c.name, from: c.old.get(a.id) ?? 0, to: c.next.get(a.id) ?? 0 })),
    ].filter(({ from, to }) => (replaced ? to < Math.min(from * (1 - MAX_LOSS), from - 2) : to < from))
    if (lost.length)
      holds.push(
        `${label(b)}: ${lost.map(l => `${l.name} ${l.from} → ${l.to}`).join(', ')}` +
          (replaced ? ' in der neu veröffentlichten Niederschrift' : ', obwohl die Niederschrift dieselbe ist'),
      )
  }

  const isRat = new Map(old.sessions.map(s => [s.id, s.g === RAT]))
  const highest = (c: Map<unknown, number>, rat: boolean): number =>
    Math.max(0, ...[...c].filter(([sid]) => isRat.get(sid as string) === rat).map(([, n]) => n))
  for (const s of fresh) {
    const words = s.words ?? 0
    const [speeches, votes] = counts.map(c => c.next.get(s.id) ?? 0)
    changes.push(`${label(s)}: neue Niederschrift (${speeches} Wortmeldungen, ${votes} Abstimmungen)`)
    if (words < MIN_WORDS) holds.push(`${label(s)}: neue Niederschrift hat nur ${words} Wörter`)
    else if (s.g === RAT && !(speeches && votes))
      holds.push(`${label(s)}: neue Ratsniederschrift mit ${speeches} Wortmeldungen und ${votes} Abstimmungen`)
    else if (words > LONG_WORDS && !speeches && !votes)
      holds.push(`${label(s)}: ${words} Wörter, aber keine Wortmeldung und keine Abstimmung erkannt`)
    for (const c of counts) {
      const n = c.next.get(s.id) ?? 0
      const max = highest(c.old, s.g === RAT)
      if (n > max * MAX_RATIO) holds.push(`${label(s)}: ${n} ${c.name}, bisheriger Höchstwert ${max}`)
    }
  }

  const speakers = new Map<string, number>()
  for (const [sid, name, party] of old.speech) {
    if (!same.has(sid)) continue
    const k = JSON.stringify([sid, name, party])
    speakers.set(k, (speakers.get(k) ?? 0) + 1)
  }
  for (const [sid, name, party] of next.speech) {
    const k = JSON.stringify([sid, name, party])
    const n = speakers.get(k)
    if (n) speakers.set(k, n - 1)
  }
  const moved = [...speakers].flatMap(([k, n]) =>
    n > 0 ? [[JSON.parse(k) as [string, string, string], n] as const] : [],
  )
  const reassigned = moved.reduce((a, [, n]) => a + n, 0)
  const who = [...new Set(moved.map(([[, name, party]]) => `${name} (${party})`))].sort()
  if (reassigned > MAX_REASSIGNED)
    holds.push(
      `${reassigned} Wortmeldungen in unveränderten Niederschriften anderen Personen oder Fraktionen zugeordnet, bisher: ` +
        who.slice(0, 10).join(', ') +
        (who.length > 10 ? ` und ${who.length - 10} weitere` : ''),
    )
  else if (reassigned) changes.push(`${reassigned} ältere Wortmeldungen neu zugeordnet, bisher: ${who.join(', ')}`)

  if (Math.abs(next.council.length - old.council.length) > old.council.length * MAX_COUNCIL_CHANGE)
    holds.push(`Der aktuelle Rat hat ${next.council.length} statt ${old.council.length} Mitglieder`)

  return { changes, holds, warnings: report.problems }
}

/** stands for exactly these findings, so accepting them does not let later ones through */
export const code = (holds: readonly string[]): string =>
  createHash('sha256')
    .update([...holds].sort().join('\n'))
    .digest('hex')
    .slice(0, 10)

const json = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
const list = (title: string, xs: readonly string[]): string[] =>
  xs.length ? [`**${title}**`, '', ...xs.map(x => `- ${x}`), ''] : []

if (import.meta.main) {
  const [oldPath, nextPath, reportPath] = process.argv.slice(2)
  if (!oldPath || !nextPath || !reportPath) {
    console.error('usage: bun scripts/guard.ts <published records.json> <new records.json> <fetch-report.json>')
    process.exit(2)
  }
  const { ACCEPT, APPROVAL, DRY_RUN, CHANGED, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env
  const changed = CHANGED !== 'false'
  const { changes, holds, warnings } = judge(
    json(oldPath) as Records,
    json(nextPath) as Records,
    json(reportPath) as FetchReport,
  )
  // names the dataset, so the approval covers this one and not whatever a later run finds
  if (APPROVAL === 'always' && changed)
    holds.push(`Freigabe für jede Änderung verlangt (Datenstand ${code([readFileSync(nextPath, 'utf8')])})`)
  const accepted = holds.length > 0 && ACCEPT === code(holds)
  const held = holds.length > 0 && !accepted
  const publish = changed && !held && DRY_RUN !== 'true'

  const status = held
    ? 'Zurückgehalten: Es wurde nichts veröffentlicht.'
    : DRY_RUN === 'true'
      ? 'Probelauf: Es wurde nichts veröffentlicht.'
      : publish
        ? 'Die neuen Daten werden veröffentlicht.'
        : 'Keine neuen Daten.'
  const text = [
    status,
    '',
    ...list(accepted ? 'Auffällig, von Hand freigegeben' : 'Auffällig', holds),
    ...list('Nicht geladen, der nächste Lauf versucht es erneut', warnings),
    ...list('Neu', changes),
    ...(held
      ? [
          'Wenn die Auffälligkeiten in Ordnung sind, genau diese freigeben:',
          '',
          '```sh',
          `gh workflow run data-import.yml -f accept=${code(holds)}`,
          '```',
          '',
        ]
      : []),
  ]
    .join('\n')
    // names come from the minutes: no GitHub notification for someone who happens to have that login
    .replaceAll('@', '(at)')
  console.log(text)
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, text)
  if (GITHUB_OUTPUT) {
    const minutes = changes.filter(c => c.includes('Niederschrift')).length
    const alert = held || warnings.length > 0 || DRY_RUN === 'true' ? text : ''
    appendFileSync(
      GITHUB_OUTPUT,
      `publish=${publish}\nsubject=chore(data): import council data (${minutes} new or updated minutes)\n` +
        `alert<<END_OF_ALERT\n${alert}\nEND_OF_ALERT\n`,
    )
  }
}
