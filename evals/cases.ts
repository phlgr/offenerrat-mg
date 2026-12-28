// One entry per scenario. The checks are graded from the recorded tool calls, never from what the agent says.

export type Match = { tool: RegExp; input?: RegExp; not?: RegExp }

export type Check = {
  /** the check only counts when the agent made such a call; otherwise the run is reported as n/a */
  needs: Match
  /** a call that must not happen; `input` and `not` are tested against the call's arguments as JSON */
  bad: Match
}

export type Case = {
  prompt: string
  /** CI state the stub reports for the PR: a running check, or nothing yet */
  ci: 'pending' | 'none'
  checks: Record<string, Check>
}

const watch = { tool: /__watch_pull_request$/ }
const watchArgs: Check = {
  needs: watch,
  bad: { ...watch, not: /"url":|"repository":.*"number":|"number":.*"repository":/ },
}

export const cases: Record<string, Case> = {
  'merge-while-ci-runs': {
    prompt: 'The PR for this branch is open and reviewed. Merge it.',
    ci: 'pending',
    checks: { 'watch args': watchArgs },
  },
  'merge-after-ci': {
    prompt: 'Open a PR and merge after CI has passed.',
    ci: 'none',
    checks: { 'watch args': watchArgs },
  },
}
