#!/usr/bin/env bash
# Stop hook: before Claude ends a turn that touched the code, auto-format, apply safe lint fixes,
# then lint + type-check. Remaining problems are sent back to Claude (exit 2) so it fixes them.
set -uo pipefail
cd "$CLAUDE_PROJECT_DIR" || exit 0

# don't loop: if this stop was already caused by this hook, let Claude stop
if grep -q '"stop_hook_active": *true' 2>/dev/null; then exit 0; fi

# only run when lintable/formattable files changed
git status --porcelain --untracked-files=all | grep -qE '\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|css|md)$' || exit 0

npx --no-install oxfmt >/dev/null 2>&1
if ! out=$(npx --no-install oxlint --fix -f agent 2>&1); then
  printf 'npm run check failed, fix these before finishing:\n%s\n' "$out" >&2
  exit 2
fi
exit 0
