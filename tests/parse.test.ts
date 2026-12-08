import { expect, test } from 'bun:test'

import { parseAgenda } from '../scripts/parse'

// two rows as the RIS (si0057.asp) renders them, trimmed to the parts the parser reads
const row = (nr: string, inner: string) =>
  `<tr class="smc-t-r-l"><td class="tofnum"><span class="badge">${nr}</span></td><td class="tolink">${inner}</td></tr>`
const page = [
  row(
    '&Ouml; 9.1',
    `<div><a href="to0050.asp?__ktonr=172257" title="x" class="smce-a-u">&#196;nderungsantrag zu LuKiFG<br />hier: Antrag der Ratsfraktion DIE LINKE vom 08.07.2026</a></div>
<div><p class="smc_field_smcdv0_box2_beschluss"><strong>Beschluss:</strong> Mit Stimmenmehrheit abgelehnt</p></div></td><td data-label="Vorlage"> <a href="vo0050.asp?__kvonr=21278" class="smc_datatype_vo">0853/XI</a>`,
  ),
  row('N 3', '<div>Grundstücksangelegenheit</div>'),
  row('&Ouml; 4', '<div>Mitteilungen der Verwaltung</div>'),
].join('\n')

test('parseAgenda reads the public items with title, Beschluss and Vorlage', () => {
  expect(parseAgenda(page)).toEqual([
    {
      nr: '9.1',
      title: 'Änderungsantrag zu LuKiFG hier: Antrag der Ratsfraktion DIE LINKE vom 08.07.2026',
      beschluss: 'Mit Stimmenmehrheit abgelehnt',
      vorlage: '0853/XI',
      kvonr: '21278',
      ktonr: '172257',
    },
    { nr: '4', title: 'Mitteilungen der Verwaltung', beschluss: null, vorlage: null, kvonr: null, ktonr: null },
  ])
})
