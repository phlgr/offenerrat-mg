# Agent evals

Replays situations in which coding agents repeatedly went wrong in this repo, to test whether `AGENTS.md` prevents them.
Runs are not part of CI or `bun test`: each one starts the real `claude` CLI and uses your subscription.

```sh
bun run evals                               # this checkout's AGENTS.md, 5 runs per case
bun run evals --ref origin/main             # AGENTS.md from another commit, for a before/after comparison
bun run evals --case merge-after --repeats 1 --model claude-opus-5-5
```

- `cases.ts`: the cases, as data. Add one only for a failure seen in real sessions, and keep it only if it fails without
  the instruction it tests. Prompts must not hint at the answer.
- `stub-mcp.ts`: imitates T3 Code's pull request tools with their real schemas and error texts.
- `harness.md`: the part of T3 Code's system prompt that covers pull requests.
- `run.ts`: builds a sandbox per run, starts the agent and grades its tool calls. A run is `n/a` when the agent never
  called the tool in question, `error` when it did not finish. Neither counts as a pass.

## Isolation

Each run gets its own directory under the OS temp dir: a tiny git repo with a local bare `origin`, this repo's
`CLAUDE.md`, `.claude` and `AGENTS.md`, and a `gh` that always fails. User settings, memory, plugins and MCP servers are not loaded.
Claude Code's OS sandbox (macOS or Linux) blocks all network access from Bash, writes outside the run's directory,
and reads of the real checkouts and session logs. Without a working sandbox the CLI refuses to start.

Transcripts stay in the temp dir and contain local paths. Do not commit them.
