#!/usr/bin/env bash
set -uo pipefail
cd "$CLAUDE_PROJECT_DIR" || exit 0

# if this hook already caused this stop, let Claude stop instead of looping
if grep -q '"stop_hook_active": *true' 2>/dev/null; then exit 0; fi

git status --porcelain --untracked-files=all | grep -qE '\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|css|md)$' || exit 0

bunx oxfmt >/dev/null 2>&1
if ! out=$(bunx oxlint --fix -f agent 2>&1); then
  printf 'bun run check failed, fix these before finishing:\n%s\n' "$out" >&2
  exit 2
fi
exit 0
