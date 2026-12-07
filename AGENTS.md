# Agent notes

Ratsmonitor Mönchengladbach: static dashboard built with TanStack Start, React 19, Recharts and shadcn/ui.
Data pipeline (Python) lives in `scripts/`, see README.md.

## Commands

- `npm run fix` formats everything (oxfmt) and applies safe lint fixes (oxlint). Run it after editing.
- `npm run check` is the gate: format check + lint + TypeScript type check. It must pass before you finish.
  It takes about one second, so run it freely. `npx oxlint -f agent [path]` gives compact one-line output.
- `npm run build` prerenders every page to `dist/client` and is the slower, final check.

There is no separate `tsc` step during development: oxlint runs with `typeAware` and `typeCheck`
(`.oxlintrc.json`), so type errors show up as `typescript(TS…)` diagnostics in `npm run check`.

## Lint and format rules

- Config: `.oxlintrc.json` (oxlint) and `.oxfmtrc.json` (oxfmt). Do not add ESLint or Prettier.
- Style is enforced by the formatter only: no semicolons, single quotes, 120 columns, sorted imports,
  sorted Tailwind classes. Don't hand-format; run `npm run fix`.
- Fix the code rather than disabling a rule. If a disable is really needed, scope it to one line with a reason:
  `// oxlint-disable-next-line react/set-state-in-effect -- why`. Unused disable comments are errors.
- `src/components/ui/` is shadcn-generated (`npx shadcn add …`); some rules are relaxed there.
- Generated, never edit by hand: `src/routeTree.gen.ts` (TanStack Router), `src/data/rat.json` (pipeline).

## Claude Code

`.claude/settings.json` registers a Stop hook (`.claude/hooks/check.sh`) that runs fix + check when a turn
changed files and hands remaining problems back before the turn ends.

## Pipeline data in worktrees

The downloaded minutes (`work/<kgrnr>/pdfs/`, `txt/`, `list.html`, `fetched.json`) are gitignored, so a new
worktree starts without them. The full set lives in the main checkout's `work/`. Copy it before running
`scripts/fetch.py`, which then only downloads what is new:

```sh
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
rsync -a --prune-empty-dirs --include='*/' --include='/*/pdfs/**' --include='/*/txt/**' \
  --include='/*/list.html' --include='/*/fetched.json' --exclude='*' "$main/work/" work/
```

This leaves the checked-in `sessions.json` and `members.json` alone. After fetching new minutes in a worktree,
copy them back the same way (swap source and target) so the main checkout stays complete.
