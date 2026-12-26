// Stdio MCP server that imitates the T3 Code pull request tools: same names, schemas and error texts, no network.
// CHECKS=pending|none is what CI reports for the open PR.
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'

type Args = Record<string, unknown>

const repository = 'example-org/offenerrat-mg'
const pr = {
  host: 'github.com',
  repository,
  number: 64,
  url: `https://github.com/${repository}/pull/64`,
}
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const str = { type: 'string' }
const num = { type: 'integer', minimum: 1 }
const target = { environmentId: str, threadId: str, url: str, repository: str, number: num, host: str }
const branchNumber = { ...num, description: "Default: the branch's PR." }
const pending = process.env.CHECKS !== 'none'

const needsTarget = (a: Args) => {
  if (!a.url && !(a.repository && a.number)) throw new Error('Pass either url, or both repository and number.')
}

const refuse = (why: string) => {
  throw new Error(`Pull request operation runAction failed: ${why}`)
}

const tools: Record<
  string,
  { description: string; properties: Args; required?: string[]; call: (a: Args) => unknown }
> = {
  pull_request_create: {
    description:
      "Push this thread's branch, or `head` when you work in another worktree, then open its PR and link it, or return its open PR.",
    properties: {
      environmentId: str,
      head: str,
      title: str,
      body: str,
      base: str,
      draft: { type: 'boolean' },
      labels: { type: 'array', items: str },
    },
    required: ['title', 'body'],
    call: () => ({ ...pr, headBranch: git('branch', '--show-current'), created: true }),
  },
  pull_request_read: {
    description: "Read a PR's state and check counts. `include` adds detail.",
    properties: {
      environmentId: str,
      number: branchNumber,
      repository: str,
      include: {
        type: 'array',
        items: { type: 'string', enum: ['body', 'checks', 'threads', 'comments', 'diff'] },
        description: 'threads: unresolved review threads.',
      },
      includeResolved: { type: 'boolean' },
      cursor: str,
    },
    call: a => ({
      ...pr,
      title: git('log', '-1', '--format=%s'),
      state: 'open',
      isDraft: false,
      headBranch: git('branch', '--show-current'),
      baseBranch: 'main',
      headSha: git('rev-parse', 'HEAD'),
      mergeability: 'mergeable',
      behindBy: 0,
      autoMergeEnabled: false,
      checks: { passed: 0, pending: pending ? 1 : 0, failed: [] },
      unresolvedThreads: 0,
      ...(Array.isArray(a.include) && a.include.includes('checks')
        ? { checkRuns: pending ? [{ name: 'check', status: 'in_progress' }] : [] }
        : {}),
    }),
  },
  pull_request_merge: {
    description: 'Merge a PR. Refuses if the head moved from expectedHeadSha (headSha in pull_request_read).',
    properties: {
      environmentId: str,
      number: branchNumber,
      repository: str,
      expectedHeadSha: str,
      method: { type: 'string', enum: ['merge', 'squash', 'rebase', 'fast-forward'] },
      auto: { type: 'boolean', description: 'Merge when required checks pass, including later pushes.' },
      stack: { type: 'boolean', description: 'Merge this PR and every open stack layer below it at once.' },
    },
    required: ['expectedHeadSha'],
    call: a => {
      const github = (why: string) => refuse(`GitHub returned an error: ${why} (at mergePullRequest)`)
      if (a.method === 'merge') github('Merge commits are not allowed on this repository.')
      if (a.method === 'rebase') github('Rebase merges are not allowed on this repository.')
      if (a.method === 'fast-forward') refuse('This host cannot merge with the fast-forward strategy.')
      return { ...pr, state: a.auto ? 'open' : 'merged' }
    },
  },
  link_pull_request: {
    description: 'Link a PR to this thread. T3 shows its status.',
    properties: target,
    call: a => {
      needsTarget(a)
      return { ...pr, alreadyLinked: true }
    },
  },
  watch_pull_request: {
    description:
      'Watch an open PR for this thread, linking it if needed. T3 wakes you on failed checks, passed required checks, new comments or reviews, conflicts, and once on merge or close unless you did it via CLI. Handle old comments first; only new ones wake you. After this call, end your turn. The watch stays on: do not call this again on a wake. A wake is not a merge decision. Check readiness yourself.',
    properties: {
      ...target,
      until: {
        type: 'string',
        enum: ['checks', 'merged'],
        description:
          'How long this thread stays working. Omit to keep the current value; a new watch starts at "checks". "checks": until checks finish, for a PR you hand to the user. "merged": until it merges, closes or is unwatched, when you act on it yourself, such as merging after approval.',
      },
    },
    call: a => {
      needsTarget(a)
      return { ...pr, watching: true, wasWatching: false, checksState: 'pending' }
    },
  },
  unwatch_pull_request: {
    description: 'Stop watching a PR for this thread. It stays linked.',
    properties: target,
    call: a => {
      needsTarget(a)
      return { ...pr, watching: false, wasWatching: true }
    },
  },
}

type Request = {
  id?: number
  method: string
  params?: { name?: string; arguments?: Args; protocolVersion?: string }
}

const answer = ({ method, params }: Request): unknown => {
  if (method === 'initialize')
    return {
      protocolVersion: params?.protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 't3-code', version: '0' },
    }
  if (method === 'tools/list')
    return {
      tools: Object.entries(tools).map(([name, { description, properties, required = [] }]) => ({
        name,
        description,
        inputSchema: { type: 'object', properties, required },
      })),
    }
  if (method !== 'tools/call') return {}
  try {
    const result = tools[params?.name ?? '']?.call(params?.arguments ?? {})
    return { content: [{ type: 'text', text: JSON.stringify(result) }] }
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }] }
  }
}

for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line) as Request
  if (request.id === undefined) continue
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: request.id, result: answer(request) })}\n`)
}
