import { afterAll, expect, test } from 'bun:test'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

import { GREMIEN, RAT } from '../scripts/gremien'
import { minutesId, type Session } from '../scripts/parse'

// The automatic import runs in a fresh checkout: the published results are there, the texts of the minutes are not
const dir = mkdtempSync(`${tmpdir()}/import-`)
afterAll(() => rmSync(dir, { recursive: true }))

type Records = {
  sessions: { id: string; d: string; prot: boolean; pdf: string | null }[]
  speech: [string, string, string, string, number][]
  motions: [string, string[], string, string, string, string, number | null, string | null, string | null, unknown][]
  votes: [string, string, string][]
  [key: string]: unknown
}
const checkout = (name: string): string => {
  const work = `${dir}/${name}`
  cpSync('work', work, { recursive: true, filter: f => !/\/(pdfs|txt|agenda|list\.html|fetched\.json)$/.test(f) })
  return work
}
const read = (work: string): Records => JSON.parse(readFileSync(`${work}/records.json`, 'utf8')) as Records
async function run(script: string, work: string, env: Record<string, string> = {}): Promise<string> {
  // not spawnSync: the stand-in for the RIS below runs in this process
  const p = Bun.spawn([process.execPath, script, work, '--new'], { env: { ...process.env, ...env }, stderr: 'pipe' })
  const [out, err, exit] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited])
  if (exit) throw new Error(out + err)
  return out
}

test('without new minutes, the published records come out unchanged', async () => {
  const work = checkout('unchanged')
  await run('scripts/build.ts', work)
  expect(readFileSync(`${work}/records.json`, 'utf8') === readFileSync('work/records.json', 'utf8')).toBe(true)
})

test('new minutes are read with the published people, all other rows stay', async () => {
  const work = checkout('new')
  const before = read(work)
  const file = `${work}/${RAT}/sessions.json`
  const list = JSON.parse(readFileSync(file, 'utf8')) as Session[]
  const session = { date: '31.12.2029', start: '15:00', end: '16:00', text: '', ksinr: '999999' }
  const docs: Session['docs'] = [['999998', 'Niederschrift Öffentlich']]
  writeFileSync(file, JSON.stringify([{ ...session, docs }, ...list]))
  mkdirSync(`${work}/${RAT}/txt`)
  // by surname only, and not on the attendance list: that takes the names from earlier minutes
  writeFileSync(
    `${work}/${RAT}/txt/2029-12-31_999999.txt`,
    'Anwesend:\nRatsherr Martin Heinen\nTagesordnung\n1. Neue Radwege\n' +
      'RH Heinen erläutert den Radverkehr. RF Gauselmann stimmt dem zu.\nAbstimmungsergebnis: Einstimmig beschlossen\n\f',
  )
  await run('scripts/build.ts', work)
  const after = read(work)
  const sid = `2029-12-31#${RAT}_999999`
  expect(after.speech.filter(r => r[0] === sid).map(r => r.slice(0, 3))).toEqual([
    [sid, 'Martin Heinen', 'CDU'],
    [sid, 'Josephine Gauselmann', 'SPD'],
  ])
  expect(after.votes.filter(r => r[0] === sid)).toHaveLength(1)
  for (const k of ['speech', 'votes', 'motions', 'disrupt']) {
    expect((after[k] as unknown[][]).filter(r => r[0] !== sid)).toEqual(before[k] as unknown[][])
  }
})

test('an agenda loaded later fills in a missing result, but does not replace one', async () => {
  const work = checkout('agenda')
  const { sessions, motions } = read(work)
  const kept = new Map(sessions.filter(s => s.prot).map(s => [s.id, s]))
  const only = motions.filter(m => m[8] && motions.filter(o => o[0] === m[0] && o[8] === m[8]).length === 1)
  for (const [published, beschluss, expected] of [
    ['Sonstiges', 'Einstimmiger Beschluss', 'Einstimmig'],
    ['Abgelehnt', 'Zur Kenntnis genommen', 'Abgelehnt'],
  ]) {
    const m = only.find(o => o[3] === published && kept.has(o[0]))
    if (!m) throw new Error(`no motion with the result ${published}`)
    const [, g, ksinr] = /#(\d+)_(\d+)/.exec(m[0]) ?? []
    mkdirSync(`${work}/${g}/agenda`, { recursive: true })
    const item = { nr: '99', title: m[5], beschluss, vorlage: m[7], kvonr: m[8], ktonr: null }
    writeFileSync(`${work}/${g}/agenda/${kept.get(m[0])?.d}_${ksinr}.json`, JSON.stringify([item]))
    await run('scripts/build.ts', work)
    const after = read(work).motions
    expect(after).toHaveLength(motions.length)
    expect(after.find(o => o[0] === m[0] && o[8] === m[8])).toEqual(m.with(3, expected) as typeof m)
  }
})

test('published minutes and settled agendas are not loaded from the city again', async () => {
  const work = checkout('fetch')
  const asked: string[] = []
  const lists = new Map(
    [...GREMIEN.keys()].map(g => [g, JSON.parse(readFileSync(`work/${g}/sessions.json`, 'utf8')) as Session[]]),
  )
  const published = new Map(read(work).sessions.map(s => [s.id.split('_').at(-1), s]))
  const server = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url)
      asked.push(url.pathname + url.search)
      const rows = lists.get(Number(url.searchParams.get('__kgrnr')))
      if (!url.pathname.endsWith('si0041.asp') || !rows) return new Response('')
      return new Response(
        rows
          .map(s => {
            const links = s.docs.map(([id, label]) => `<a href="getfile.asp?id=${id}">${label}</a>`)
            return `<tr><td>${s.date} ${s.start}-${s.end} __ksinr=${s.ksinr} ${links.join(' ')}</td></tr>`
          })
          .join(''),
      )
    },
  })
  // fetch.ts insists on pdftotext, which CI lacks and nothing here needs
  mkdirSync(`${dir}/bin`)
  writeFileSync(`${dir}/bin/pdftotext`, '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  const PATH = `${dir}/bin:${process.env.PATH}`
  await run('scripts/fetch.ts', work, { RIS_BASE: server.url.origin, RIS_DELAY: '0', PATH })
  await server.stop(true)

  const wanted = [...lists.values()].flat().filter(s => {
    const id = minutesId(s.docs)
    return id !== null && published.get(s.ksinr)?.pdf !== id
  })
  expect(asked.filter(u => u.includes('getfile'))).toHaveLength(wanted.length)
  const yearAgo = new Date(Date.now() - 366 * 86_400_000).toISOString().slice(0, 10)
  const agendas = asked.filter(u => u.includes('si0057')).map(u => u.split('=').at(-1))
  expect(agendas.filter(k => (published.get(k)?.d ?? '9999') < yearAgo)).toEqual([])
})
