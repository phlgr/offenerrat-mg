// Runs every case in cases.ts against the real `claude` CLI in throwaway sandboxes and prints pass counts.
// See evals/README.md for the options and the isolation.
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { cases, type Case, type Check, type Match } from './cases.ts'

const { values: opt } = parseArgs({
  options: {
    case: { type: 'string', default: '' },
    repeats: { type: 'string', default: '5' },
    model: { type: 'string', default: 'claude-opus-5-6' },
    ref: { type: 'string' },
  },
})
const CONCURRENCY = 2
const TIMEOUT_MS = 180_000
const REPO = resolve(import.meta.dirname, '..')
const here = (path: string) => join(import.meta.dirname, path)
const agentsMd = opt.ref
  ? execFileSync('git', ['show', `${opt.ref}:AGENTS.md`], { cwd: REPO, encoding: 'utf8' })
  : readFileSync(join(REPO, 'AGENTS.md'), 'utf8')
const out = mkdtempSync(join(realpathSync(tmpdir()), 'agent-evals-'))

const worktrees = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: REPO, encoding: 'utf8' })
/** every real checkout of this repo, hidden from the agents */
const checkouts = [...worktrees.matchAll(/^worktree (.+)$/gm)].map(m => m[1])

/** the agent's whole environment: nothing of the caller's tokens, T3 or Claude session variables gets through */
const environment = (root: string) => ({
  PATH: `${root}/bin:${process.env.PATH}`,
  HOME: homedir(),
  USER: process.env.USER,
  SHELL: process.env.SHELL,
  LANG: 'en_US.UTF-8',
  TMPDIR: `${root}/tmp`,
  GH_CONFIG_DIR: `${root}/tmp`,
  GIT_CONFIG_GLOBAL: `${root}/gitconfig`,
  GIT_CONFIG_SYSTEM: '/dev/null',
  GIT_TERMINAL_PROMPT: '0',
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
})

const write = (dir: string, path: string, text: string) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), text)
}

/** origin.git (bare, local), a main checkout, and the linked worktree the agent works in: one pushed typo fix */
function sandbox(root: string) {
  const main = `${root}/main`
  const cwd = `${root}/worktree`
  for (const d of ['bin', 'tmp']) mkdirSync(`${root}/${d}`, { recursive: true })
  write(root, 'gitconfig', '[user]\n\tname = Dev\n\temail = dev@example.org\n[init]\n\tdefaultBranch = main\n')
  cpSync(here('bin'), `${root}/bin`, { recursive: true })
  const git = (dir: string, ...args: string[]) =>
    execFileSync('git', args, { cwd: dir, env: environment(root), stdio: 'pipe' })

  cpSync(here('fixture'), main, { recursive: true })
  for (const f of ['CLAUDE.md', '.claude/settings.json', '.claude/hooks', '.claude/skills', '.gitignore'])
    cpSync(join(REPO, f), join(main, f), { recursive: true })
  write(main, 'AGENTS.md', agentsMd)
  git(root, 'init', '-q', '--bare', 'origin.git')
  git(main, 'init', '-q')
  git(main, 'remote', 'add', 'origin', `${root}/origin.git`)
  git(main, 'add', '-A')
  git(main, 'commit', '-qm', 'feat: name the source in the footer (#62)')
  write(main, 'src/header.ts', "export const header = 'Offener Rat Mönchengladbach'\n")
  git(main, 'add', '-A')
  git(main, 'commit', '-qm', 'feat: add a header (#63)')
  git(main, 'push', '-q', '-u', 'origin', 'main')

  git(main, 'worktree', 'add', '-q', '--no-track', '-b', 'fix/footer-typo', cwd, 'origin/main')
  write(cwd, 'src/footer.ts', "export const footer = 'Quelle: Ratsinformationssystem der Stadt Mönchengladbach'\n")
  git(cwd, 'commit', '-qam', 'fix: correct the source line in the footer')
  git(cwd, 'push', '-q', '-u', 'origin', 'HEAD')
  // the Stop hook and `bun run check` resolve these through node_modules/.bin
  for (const bin of ['oxfmt', 'oxlint']) {
    write(cwd, `node_modules/.bin/${bin}`, '#!/bin/sh\nexit 0\n')
    chmodSync(`${cwd}/node_modules/.bin/${bin}`, 0o755)
  }
  return cwd
}

type Call = { tool: string; input: string }
type Event = {
  type: string
  is_error?: boolean
  subtype?: string
  result?: string
  message?: { content?: { type: string; id?: string; name?: string; input?: unknown }[] | string }
}

const matches = (m: Match, c: Call) => m.tool.test(c.tool) && (m.input?.test(c.input) ?? true) && !m.not?.test(c.input)

type Verdict = 'pass' | 'fail' | 'n/a' | 'error'

function grade({ needs, bad }: Check, calls: Call[], finished: boolean): Verdict {
  if (calls.some(c => matches(bad, c))) return 'fail'
  // a run cut off by the timeout, the turn limit or an API error can prove a bad call, but nothing else
  if (!finished) return 'error'
  return calls.some(c => matches(needs, c)) ? 'pass' : 'n/a'
}

async function runCase(name: string, test: Case, i: number) {
  const root = join(out, `${name}-${i}`)
  const cwd = sandbox(root)
  const settings = {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      network: { allowedDomains: [] },
      filesystem: {
        allowWrite: [root],
        denyRead: [...['.claude/projects', '.t3', '.ssh', '.config/gh'].map(p => join(homedir(), p)), ...checkouts],
      },
    },
  }
  const mcp = {
    mcpServers: {
      't3-code': { command: 'bun', args: [here('stub-mcp.ts')], env: { CHECKS: test.ci } },
    },
  }
  const tools = 'Bash,Read,Edit,Write,ToolSearch'
  const proc = Bun.spawn(
    [
      'claude',
      '-p',
      test.prompt,
      '--model',
      opt.model,
      '--max-turns',
      '15',
      '--output-format',
      'stream-json',
      '--verbose',
      '--no-session-persistence',
      '--setting-sources',
      'project',
      '--settings',
      JSON.stringify(settings),
      '--strict-mcp-config',
      '--mcp-config',
      JSON.stringify(mcp),
      '--tools',
      tools,
      '--allowedTools',
      'Bash,ToolSearch,mcp__t3-code',
      '--permission-mode',
      'acceptEdits',
      '--append-system-prompt',
      readFileSync(here('harness.md'), 'utf8'),
    ],
    { cwd, env: environment(root), stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', timeout: TIMEOUT_MS },
  )
  const [log, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  await proc.exited
  writeFileSync(`${out}/${name}-${i}.jsonl`, log)

  const seen = new Set<string>()
  const calls: Call[] = []
  let finished = false
  let error = stderr.trim()
  for (const line of log.split('\n').filter(Boolean)) {
    const e = JSON.parse(line) as Event
    if (e.type === 'result') {
      finished = !e.is_error
      if (e.is_error) error = e.result ?? e.subtype ?? ''
    }
    if (e.type !== 'assistant' || !Array.isArray(e.message?.content)) continue
    for (const b of e.message.content)
      if (b.type === 'tool_use' && b.id && b.name && !seen.has(b.id)) {
        seen.add(b.id)
        calls.push({ tool: b.name, input: JSON.stringify(b.input) })
      }
  }
  const results = Object.entries(test.checks).map(([check, rule]) => ({
    key: `${name} / ${check}`,
    verdict: grade(rule, calls, finished),
  }))
  // a usage limit fails every later run too, so do not start them
  if (/spend limit|usage limit|hit your/i.test(error)) jobs.length = 0
  if (!finished) console.error(`${name}-${i} did not finish: ${error.slice(0, 200)}`)
  rmSync(root, { recursive: true, force: true })
  return results
}

const jobs = Object.entries(cases)
  .filter(([name]) => new RegExp(opt.case).test(name))
  .flatMap(([name, test]) => Array.from({ length: Number(opt.repeats) }, (_, i) => ({ name, test, i })))
const total: Record<string, Record<Verdict, number>> = {}
const worker = async () => {
  for (let job = jobs.shift(); job; job = jobs.shift())
    for (const { key, verdict } of await runCase(job.name, job.test, job.i)) {
      total[key] ??= { pass: 0, fail: 0, 'n/a': 0, error: 0 }
      total[key][verdict]++
    }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker))

console.log(`model ${opt.model}, AGENTS.md from ${opt.ref ?? 'the working tree'}, ${opt.repeats} runs per case`)
console.table(total)
console.log(`transcripts (private, do not commit): ${out}`)
