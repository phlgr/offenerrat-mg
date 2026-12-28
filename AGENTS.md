# Agent notes

Offener Rat Mönchengladbach: static dashboard built with TanStack Start, React 19, Recharts and shadcn/ui.
Data pipeline (TypeScript, run with Bun) lives in `scripts/`, see README.md.

## Tooling

Bun is the package manager, script runner and runtime: use `bun install`, `bun run <script>`, `bunx <bin>` and
`bun <file>.ts`, never npm/npx/node. The Bun version is pinned in `mise.toml` (`mise install`).
The pipeline needs `pdftotext` (poppler) on the PATH for `fetch.ts`.

## Commands

- `bun run fix` formats everything (oxfmt) and applies safe lint fixes (oxlint). Run it after editing.
- `bun run check` is the gate: format check + lint + TypeScript type check. It must pass before you finish.
  It takes about one second, so run it freely. `bunx oxlint -f agent [path]` gives compact one-line output.
- `bun test` runs the unit tests in `tests/` (filters, stats, dataset invariants, `scripts/lib/py.ts`).
- `bun run build` prerenders every page to `dist/client` and is the slower, final check.
- `bun run budget` (after a build) fails when a JS/CSS chunk outgrows its gzip limit in `tests/budget.ts`.
  Raise a limit only in the PR that explains the growth.
- `bun run smoke` (after a build) opens every prerendered page in headless Chromium at 360px and fails on
  console errors, failed requests, horizontal overflow, or a dashboard that ignores its filters. Needs
  `bunx playwright install chromium-headless-shell` once. CI runs all of these.

There is no separate `tsc` step during development: oxlint runs with `typeAware` and `typeCheck`
(`.oxlintrc.json`), so type errors show up as `typescript(TS…)` diagnostics in `bun run check`.

## Lint and format rules

- Config: `.oxlintrc.json` (oxlint) and `.oxfmtrc.json` (oxfmt). Do not add ESLint or Prettier.
- Style is enforced by the formatter only: no semicolons, single quotes, 120 columns, sorted imports,
  sorted Tailwind classes. Don't hand-format; run `bun run fix`.
- Fix the code rather than disabling a rule. If a disable is really needed, scope it to one line with a reason:
  `// oxlint-disable-next-line react/set-state-in-effect -- why`. Unused disable comments are errors.
- `src/components/ui/` is shadcn-generated (`bunx --bun shadcn add …`); some rules are relaxed there.
- Generated, never edit by hand: `src/routeTree.gen.ts` (TanStack Router), `src/data/rat.json` (pipeline).
- `scripts/` is checked like the app (`tsconfig.scripts.json`, Bun types). `scripts/lib/py.ts` keeps the
  pipeline's results identical to the former Python version (Unicode-aware `\w`/`\b`, Counter tie order, difflib,
  Python's JSON layout for `work/*.json`). Write pipeline regexes with its `re()` (a `String.raw` source),
  not as `/…/` literals: JavaScript's `\w` and `\b` are ASCII-only and miss umlauts.

## Pull requests

- T3 Code's `watch_pull_request`, `unwatch_pull_request` and `link_pull_request` need `url`, or `repository` and
  `number` together. Unlike `pull_request_read` and `pull_request_merge` they do not default to the branch's PR,
  and `number` alone fails. Pass the `url` that `pull_request_create` or `pull_request_read` returned.

## Claude Code

`.claude/settings.json` registers a Stop hook (`.claude/hooks/check.sh`) that runs fix + check when a turn
changed files and hands remaining problems back before the turn ends.

## Pipeline data in worktrees

The downloaded minutes and agendas (`work/<kgrnr>/pdfs/`, `txt/`, `agenda/`, `list.html`, `fetched.json`) are gitignored, so a new
worktree starts without them. The full set lives in the main checkout's `work/`. Copy it before running
`scripts/fetch.ts`, which then only downloads what is new:

```sh
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
rsync -a --prune-empty-dirs --include='*/' --include='/*/pdfs/**' --include='/*/txt/**' --include='/*/agenda/**' \
  --include='/*/list.html' --include='/*/fetched.json' --exclude='*' "$main/work/" work/
```

This leaves the checked-in `sessions.json` and `members.json` alone. After fetching new minutes in a worktree,
copy them back the same way (swap source and target) so the main checkout stays complete.

## Automatic import

`.github/workflows/data-import.yml` runs `bun run data:new` weekly once it is switched on (README.md, "Automatischer
Import"). It has no texts of older minutes: `--new` reads only new minutes and copies every other row from the committed
`work/records.json`. A PR that changes pipeline rules must therefore include the data regenerated from all texts with
`bun run data` (not `data:build` alone: minutes the import loaded are missing from your `work/`). Otherwise the new rule
applies to new minutes only. `tests/import.test.ts` checks that `--new` leaves the published rows as they are.
