import path from 'node:path'

import { AxeBuilder } from '@axe-core/playwright'
import { chromium, type Page } from 'playwright'

const DIST = path.resolve(process.env.DIST ?? path.join(import.meta.dirname, '../dist/client'))
const PHONE = { width: 360, height: 780 }
const DESKTOP = { width: 1280, height: 900 }
const WORKERS = 6
const DESKTOP_SAMPLE = ['/', '/mitglieder/', '/methodik/', '/fraktion/spd/', '/mitglied/karl-sasserath/']
const SHARED: [url: string, applied: string][] = [
  ['/?fraktion=spd&von=2010&thema=haushalt-finanzen', '[aria-label="SPD entfernen"]'],
  ['/fraktion/spd/?von=2010&bis=2014', '[data-slot=select-trigger]:has-text("2014")'],
  ['/mitglieder/?suche=karl&wp=X', 'input[value="karl"]'],
  ['/mitglieder/?geschlecht=frauen&sortierung=wenigste', 'th[aria-sort=ascending]'],
  ['/fraktion/spd/?von=2025-11-05&sortierung=wenigste', 'th[aria-sort=ascending]'],
  ['/mitglied/karl-sasserath/?fraktion=gruene', 'h1'],
]

const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const p = decodeURIComponent(new URL(req.url).pathname)
    for (const f of [path.join(DIST, p), path.join(DIST, p, 'index.html')]) {
      const file = Bun.file(f)
      if (f.startsWith(DIST) && !f.endsWith('/') && (await file.exists()))
        // hashed file names never change, so Chromium may reuse the chunks and their compiled code across pages
        return new Response(file, { headers: p.startsWith('/assets/') ? { 'cache-control': 'max-age=3600' } : {} })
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

const external = (url: string) => /^https?:/.test(url) && !url.startsWith(origin)

function watch(page: Page, where: () => string) {
  page.on(
    'console',
    m => m.type() === 'error' && !external(m.location().url) && fail(where(), `console error: ${m.text()}`),
  )
  page.on('pageerror', e => fail(where(), `uncaught: ${e.message}`))
  page.on('requestfailed', r => !external(r.url()) && fail(where(), `request failed: ${r.url()}`))
  page.on('response', r => r.status() >= 400 && r.url().startsWith(origin) && fail(where(), `${r.status()} ${r.url()}`))
}

/** Opens a page and waits until React has hydrated all of it and neither DOM nor network has changed for 100 ms.
 * Playwright's 'networkidle' proves less and always costs 500 ms. */
async function open(page: Page, url: string, where: string) {
  await page.goto(origin + url, { waitUntil: 'load' })
  const settled = await page.evaluate(
    () =>
      new Promise<boolean>(resolve => {
        const QUIET = 100
        const started = performance.now()
        let last = started
        const touch = () => (last = performance.now())
        const dom = new MutationObserver(touch)
        dom.observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
        const net = new PerformanceObserver(touch)
        net.observe({ type: 'resource' })
        const poll = setInterval(() => {
          const now = performance.now()
          const done =
            now - last >= QUIET &&
            [...document.querySelectorAll('main, main *')].every(e =>
              Object.keys(e).some(k => k.startsWith('__reactFiber$')),
            )
          if (!done && now - started < 15_000) return
          clearInterval(poll)
          dom.disconnect()
          net.disconnect()
          resolve(done)
        }, 20)
      }),
  )
  if (!settled) fail(where, 'did not hydrate and settle within 15 s')
}

async function visit(page: Page, url: string, label: string) {
  await open(page, url, `${label} ${url}`)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (overflow > 0) fail(`${label} ${url}`, `${overflow}px wider than the screen`)
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main *')]
      .filter(e => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && e.scrollWidth - e.clientWidth > 1)
      .map(e => `${e.scrollWidth - e.clientWidth}px in "${e.innerText.trim().slice(0, 40).replace(/\s+/g, ' ')}"`),
  )
  for (const h of hidden)
    fail(
      `${label} ${url}`,
      `content scrolls sideways inside its card, hiding ${h}. Let it wrap, shrink or hide below sm`,
    )
  const slashless = await page.evaluate(() =>
    [...document.querySelectorAll('a[href]')]
      .map(a => new URL(a.getAttribute('href') ?? '', location.href))
      .filter(u => u.origin === location.origin && !u.pathname.endsWith('/') && !/\.\w+$/.test(u.pathname))
      .map(u => u.pathname),
  )
  for (const p of new Set(slashless))
    fail(`${label} ${url}`, `link to ${p} has no trailing slash, so analytics counts the page twice. Use to="${p}/"`)
}

// Nothing outside localhost resolves. A page.route() would also block it, but turns off Chromium's HTTP cache.
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] })

type Scheme = 'light' | 'dark'
type Job = { where: string; viewport: typeof PHONE; scheme?: Scheme; run: (page: Page) => Promise<void> }

async function axe(page: Page, url: string, where: string) {
  await open(page, url, where)
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'))
  await page.evaluate(() =>
    Promise.all(document.getAnimations().flatMap(a => (a instanceof CSSTransition ? [a.finished] : []))),
  )
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  for (const v of violations)
    fail(where, `${v.id} (${v.nodes.length}×): ${v.nodes[0]?.failureSummary?.split('\n')[1]?.trim()}`)
}

async function filterAndNavigate(desktop: Page) {
  const where = '/ (filter)'
  await open(desktop, '/', where)
  const kpi = desktop.locator('[data-slot=card]', { hasText: 'Wortmeldungen' }).first()
  const before = await kpi.innerText()
  await desktop.locator('[aria-label=Fraktion] button', { hasText: /^SPD$/ }).click()
  await desktop.waitForURL(/fraktion=spd/)
  const changed = await kpi
    .filter({ hasNotText: before })
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  if (!changed) fail(where, 'KPIs did not change after picking SPD')
  await desktop.getByRole('link', { name: 'Methodik', exact: true }).click()
  await desktop.waitForURL(/methodik/)
  // the URL changes before the page's chunk has loaded, and the next job in this tab would abort that request
  await desktop.getByRole('heading', { level: 1, name: 'Methodik' }).waitFor()
  if (!new URL(desktop.url()).pathname.endsWith('/'))
    fail(where, `nav link went to ${desktop.url()} without a trailing slash`)
}

// slowest first, so no worker is left alone with an axe run at the end
const jobs: Job[] = [
  ...(['light', 'dark'] as const).flatMap(scheme =>
    DESKTOP_SAMPLE.map((url): Job => {
      const where = `axe ${scheme} ${url}`
      return { where, viewport: DESKTOP, scheme, run: page => axe(page, url, where) }
    }),
  ),
  { where: '/ (filter)', viewport: DESKTOP, run: filterAndNavigate },
  ...SHARED.map(([url, applied]): Job => ({
    where: `desktop ${url}`,
    viewport: DESKTOP,
    run: async page => {
      await visit(page, url, 'desktop')
      if (!(await page.locator(applied).first().isVisible())) fail(url, `URL filters not applied (${applied})`)
    },
  })),
  ...DESKTOP_SAMPLE.map((url): Job => ({
    where: `desktop ${url}`,
    viewport: DESKTOP,
    run: page => visit(page, url, 'desktop'),
  })),
  ...pages.map((url): Job => ({ where: `phone ${url}`, viewport: PHONE, run: page => visit(page, url, 'phone') })),
]

async function worker() {
  let where = ''
  const tabs = new Map<string, Page>()
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { viewport, scheme = 'light', run } = job
    where = job.where
    const key = `${viewport.width} ${scheme}`
    let page = tabs.get(key)
    if (!page) {
      page = await (await browser.newContext({ viewport, colorScheme: scheme })).newPage()
      watch(page, () => where)
      tabs.set(key, page)
    }
    await run(page)
  }
}

try {
  await Promise.all(Array.from({ length: WORKERS }, worker))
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
