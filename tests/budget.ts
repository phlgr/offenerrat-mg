/** Size budget for the built assets: fails when a chunk outgrows its gzip limit, so a heavy dependency or a dataset
 * that suddenly doubles shows up in review rather than in visitors' data plans. Prints a table, and writes it to the
 * GitHub job summary in CI. Run `bun run build` first, then `bun run budget`.
 *
 * Limits leave about 5 % headroom over the sizes at the time they were set. Raise one deliberately, in the same PR
 * that explains why the chunk had to grow. */
import { readdirSync, readFileSync, appendFileSync } from 'node:fs'
import path from 'node:path'

const ASSETS = path.resolve(import.meta.dirname, '../dist/client/assets')
const KB = 1024
// chunk name (without the content hash) → gzip limit in bytes
const LIMITS: Record<string, number> = {
  'index.js': 230 * KB, // entry: React, router, and the dataset (src/data/rat.json)
  'chart.js': 125 * KB, // Recharts, loaded by pages with charts
  'dashboard.js': 40 * KB,
  'index.css': 14 * KB,
}
const OTHER = 20 * KB // any other chunk: a route or a small shared module

const rows = readdirSync(ASSETS)
  .filter(f => /\.(js|css)$/.test(f))
  .map(f => {
    const name = f.replace(/-[\w-]{8}(?=\.\w+$)/, '')
    const bytes = readFileSync(path.join(ASSETS, f))
    const gzip = Bun.gzipSync(bytes, { level: 9 }).length
    const limit = LIMITS[name] ?? OTHER
    return { f, name, raw: bytes.length, gzip, limit, over: gzip > limit }
  })
  .sort((a, b) => b.gzip - a.gzip)

const kb = (n: number) => `${(n / KB).toFixed(1)} KB`
const table = [
  '| chunk | raw | gzip | budget | |',
  '|---|--:|--:|--:|---|',
  ...rows.map(r => `| ${r.name} | ${kb(r.raw)} | ${kb(r.gzip)} | ${kb(r.limit)} | ${r.over ? '❌ over' : '✅'} |`),
].join('\n')
console.log(table)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Bundle budget\n${table}\n`)

const over = rows.filter(r => r.over)
if (over.length) {
  console.error(`\n${over.map(r => `${r.f}: ${kb(r.gzip)} gzip, budget ${kb(r.limit)}`).join('\n')}`)
  process.exit(1)
}
