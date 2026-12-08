import { readdirSync, readFileSync, appendFileSync } from 'node:fs'
import path from 'node:path'

const ASSETS = path.resolve(import.meta.dirname, '../dist/client/assets')
const KB = 1024
const LIMITS: Record<string, number> = {
  'index.js': 230 * KB,
  'chart.js': 125 * KB,
  'dashboard.js': 40 * KB,
  // the Anträge page carries the official titles and Vorlagen of all ~2,900 Fraktionsanträge
  // (src/data/antraege.json, ~57 KB gzip, 43 KB of it titles)
  'antraege.js': 70 * KB,
  'index.css': 14 * KB,
}
const OTHER = 20 * KB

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
