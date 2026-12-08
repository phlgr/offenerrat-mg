/** Loads every prerendered page of dist/client in headless Chromium and fails on what a visitor would notice:
 * console errors (hydration mismatches included), failed requests, sideways scrolling on a phone,
 * a dashboard that renders but doesn't react to its filters, and WCAG 2.1 AA violations found by axe-core
 * (desktop sample, light and dark).
 * Run `bun run build` first, then `bun run smoke`. */
import path from 'node:path'

import { AxeBuilder } from '@axe-core/playwright'
import { chromium, type Page } from 'playwright'

const DIST = path.resolve(process.env.DIST ?? path.join(import.meta.dirname, '../dist/client'))
const PHONE = { width: 360, height: 780 }
const DESKTOP = { width: 1280, height: 900 }
const DESKTOP_SAMPLE = ['/', '/mitglieder/', '/methodik/', '/fraktion/spd/', '/mitglied/karl-sasserath/']
// shared links: prerendered without a query string, so these must hydrate cleanly and then apply the URL
const SHARED: [url: string, applied: string][] = [
  ['/?fraktion=spd&von=2010&thema=haushalt-finanzen', '[aria-label="SPD entfernen"]'],
  ['/fraktion/spd/?von=2010&bis=2014', '[data-slot=select-trigger]:has-text("2014")'],
  ['/mitglieder/?suche=karl&wp=X', 'input[value="karl"]'],
  ['/mitglieder/?geschlecht=frauen&sortierung=wenigste', 'th[aria-sort=ascending]'],
  ['/mitglied/karl-sasserath/?fraktion=gruene', 'h1'],
]

const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const p = decodeURIComponent(new URL(req.url).pathname)
    for (const f of [path.join(DIST, p), path.join(DIST, p, 'index.html')]) {
      const file = Bun.file(f)
      if (f.startsWith(DIST) && !f.endsWith('/') && (await file.exists())) return new Response(file)
    }
    return new Response('not found', { status: 404 })
  },
})
const origin = `http://localhost:${server.port}`

const pages = [...new Bun.Glob('**/index.html').scanSync(DIST)]
  .map(f => `/${path.dirname(f)}/`.replace(/^\/\.\/$/, '/'))
  .sort()

const failures: string[] = []
const fail = (where: string, what: string) => failures.push(`${where}: ${what}`)

function watch(page: Page, where: () => string) {
  page.on('console', m => m.type() === 'error' && fail(where(), `console error: ${m.text()}`))
  page.on('pageerror', e => fail(where(), `uncaught: ${e.message}`))
  page.on('requestfailed', r => fail(where(), `request failed: ${r.url()}`))
  page.on('response', r => r.status() >= 400 && r.url().startsWith(origin) && fail(where(), `${r.status()} ${r.url()}`))
}

async function visit(page: Page, url: string, label: string) {
  await page.goto(origin + url, { waitUntil: 'networkidle' })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (overflow > 0) fail(`${label} ${url}`, `${overflow}px wider than the screen`)
}

const browser = await chromium.launch()
async function newPage(
  viewport: { width: number; height: number },
  where: () => string,
  colorScheme: 'light' | 'dark' = 'light',
) {
  const ctx = await browser.newContext({ viewport, colorScheme })
  // keep analytics and other third parties out of the test
  await ctx.route(
    url => !url.href.startsWith(origin),
    r => r.fulfill({ status: 204, body: '' }),
  )
  const page = await ctx.newPage()
  watch(page, where)
  return page
}
try {
  const queue = [...pages]
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      let current = ''
      const phone = await newPage(PHONE, () => `phone ${current}`)
      for (let url = queue.shift(); url; url = queue.shift()) await visit(phone, (current = url), 'phone')
    }),
  )

  let current = ''
  const desktop = await newPage(DESKTOP, () => `desktop ${current}`)
  for (const url of DESKTOP_SAMPLE) await visit(desktop, (current = url), 'desktop')
  for (const [url, applied] of SHARED) {
    await visit(desktop, (current = url), 'desktop')
    if (!(await desktop.locator(applied).first().isVisible())) fail(current, `URL filters not applied (${applied})`)
  }

  for (const scheme of ['light', 'dark'] as const) {
    const page = await newPage(DESKTOP, () => `axe ${scheme} ${current}`, scheme)
    for (const url of DESKTOP_SAMPLE) {
      await page.goto(origin + (current = url), { waitUntil: 'networkidle' })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      for (const v of violations)
        fail(
          `axe ${scheme} ${url}`,
          `${v.id} (${v.nodes.length}×): ${v.nodes[0]?.failureSummary?.split('\n')[1]?.trim()}`,
        )
    }
  }

  current = '/ (filter)'
  await desktop.goto(origin + '/', { waitUntil: 'networkidle' })
  const kpi = desktop.locator('[data-slot=card]', { hasText: 'Wortmeldungen' }).first()
  const before = await kpi.innerText()
  await desktop.locator('[aria-label=Fraktion] button', { hasText: /^SPD$/ }).click()
  await desktop.waitForURL(/fraktion=spd/)
  // the charts render in a deferred pass after the filter bar, so give them a moment
  const changed = await kpi
    .filter({ hasNotText: before })
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  if (!changed) fail(current, 'KPIs did not change after picking SPD')
} finally {
  await browser.close()
  await server.stop()
}

console.log(
  `checked ${pages.length} pages at ${PHONE.width}px and ${DESKTOP_SAMPLE.length} at ${DESKTOP.width}px (axe: light and dark)`,
)
if (failures.length) {
  console.error([...new Set(failures)].join('\n'))
  process.exit(1)
}
