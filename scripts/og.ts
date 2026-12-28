import { readFileSync } from 'node:fs'
import path from 'node:path'

import { chromium } from 'playwright'

import { PARTIES, members, sessions, speech } from '../src/data.ts'

const ROOT = path.resolve(import.meta.dirname, '..')

const css = readFileSync(path.join(ROOT, 'src/index.css'), 'utf8')
const cssColor = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1] // the light theme comes first
const NAMES = [0, 1, 2, 3, 4, 5, 6].map(p => `p${p}`).concat('p-other')
const COLORS = NAMES.map(n => cssColor(n) ?? '')
const EDGES = NAMES.map(n => cssColor(`${n}-edge`))
const years = [...new Set(sessions.map(s => s.year))].sort((a, b) => a - b)
const stacks = years.map(() => COLORS.map(() => 0))
for (const [s, m] of speech) stacks[years.indexOf(sessions[s].year)][Math.min(members[m].party, 7)]++
const max = Math.max(...stacks.map(r => r.reduce((a, v) => a + v, 0)))

const edge = (p: number, x: number, y: number, h: number) =>
  EDGES[p] && h > 4
    ? `<rect x="${x + 1.25}" y="${y + 1.25}" width="${bw - 8.5}" height="${h - 2.5}" fill="none" stroke="${EDGES[p]}"/>`
    : ''

const W = 1040
const H = 190
const bw = W / years.length
const bars = stacks
  .map((r, i) => {
    let y = H
    return r
      .map((v, p) => {
        const h = (v / max) * H
        y -= h
        return v
          ? `<rect x="${i * bw + 3}" y="${y}" width="${bw - 6}" height="${h}" fill="${COLORS[p]}" stroke="#fafafa" stroke-width="1.5"/>${edge(p, i * bw + 3, y, h)}`
          : ''
      })
      .join('')
  })
  .join('')
const font = readFileSync(
  path.join(ROOT, 'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'),
).toString('base64')
const legend = [0, 1, 2, 3, 4, 5, 6]
  .map(
    p =>
      `<span><i style="background:${COLORS[p]};box-shadow:inset 0 0 0 1px ${EDGES[p] ?? 'transparent'}"></i>${PARTIES[p]}</span>`,
  )
  .join('')

const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
@font-face { font-family: Geist; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; font-family: Geist; background: #fafafa; color: #171717; padding: 56px 80px 48px; display: flex; flex-direction: column; }
.brand { display: flex; align-items: center; gap: 18px; font-size: 30px; font-weight: 600; letter-spacing: -0.02em; }
.logo { width: 56px; height: 56px; border-radius: 12px; background: #171717; display: grid; place-items: center; }
h1 { margin-top: 30px; font-size: 50px; font-weight: 650; letter-spacing: -0.03em; line-height: 1.08; }
p { margin-top: 12px; font-size: 24px; color: #525252; white-space: nowrap; }
.chart { margin-top: auto; }
.legend { display: flex; gap: 22px; font-size: 20px; color: #525252; margin-bottom: 14px; }
.legend i { display: inline-block; width: 14px; height: 14px; border-radius: 3px; margin-right: 8px; vertical-align: -1px; }
.axis { display: flex; justify-content: space-between; font-size: 18px; color: #737373; margin-top: 8px; }
</style></head><body>
<div class="brand"><div class="logo"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fafafa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 18v-7"/><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/></svg></div>Offener Rat Mönchengladbach</div>
<h1>Wer spricht im Rat, worüber,<br>und mit wem werden Anträge gestellt?</h1>
<p>${sessions.length.toLocaleString('de-DE')} Sitzungen von Rat und Ausschüssen seit ${years[0]}, ausgewertet aus den Protokollen</p>
<div class="chart"><div class="legend">${legend}</div>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bars}</svg>
<div class="axis"><span>${years[0]}</span><span>Wortmeldungen je Jahr</span><span>${years[years.length - 1]}</span></div></div>
</body></html>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html, { waitUntil: 'load' })
await page.evaluate('document.fonts.ready')
const out = path.join(ROOT, 'public/og.png')
await page.screenshot({ path: out })
await browser.close()
console.log(`wrote ${out}`)
