/** Writes sitemap.xml and robots.txt into dist/client after the prerender, listing every prerendered page by the URL
 * GitHub Pages serves it under (with the trailing slash, so search engines don't meet a redirect). Needs the absolute
 * site URL in VITE_SITE_URL, which the Pages workflow sets; without it there is nothing to point at, so it skips. */
import { writeFileSync } from 'node:fs'
import path from 'node:path'

const DIST = path.resolve(import.meta.dirname, '../dist/client')
const site = process.env.VITE_SITE_URL
if (!site) {
  console.log('sitemap: VITE_SITE_URL not set, skipped')
  process.exit(0)
}
const root = site.endsWith('/') ? site : `${site}/`
const pages = [...new Bun.Glob('**/index.html').scanSync(DIST)]
  .map(f => path.dirname(f))
  .map(d => (d === '.' ? '' : `${d.split(path.sep).map(encodeURIComponent).join('/')}/`))
  .sort()
const today = new Date().toISOString().slice(0, 10)
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.map(p => `  <url><loc>${root}${p}</loc><lastmod>${today}</lastmod></url>`),
  '</urlset>',
  '',
].join('\n')
writeFileSync(path.join(DIST, 'sitemap.xml'), xml)
writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${root}sitemap.xml\n`)
console.log(`sitemap: ${pages.length} pages`)
