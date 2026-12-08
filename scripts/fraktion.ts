export function wp(iso: string): string {
  const d = Number(iso.slice(0, 4)) * 100 + Number(iso.slice(5, 7))
  for (const [k, v] of [
    [202511, 'XI'],
    [202011, 'X'],
    [201407, 'IX'],
    [200911, 'VIII'],
    [200410, 'VII'],
  ] as const) {
    if (d >= k) return v
  }
  return 'VI'
}

export const WP_ORDER = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI']
const PARTY_FROM = new Map([
  ['AfD', 'IX'],
  ['Piraten', 'IX'],
  ['Volt', 'X'],
])
export const partyOk = (p: string, w: string): boolean =>
  WP_ORDER.indexOf(w) >= WP_ORDER.indexOf(PARTY_FROM.get(p) ?? 'VI')

export const BLIP = 2
export function smoothSlips(raw: readonly [string, string][]): [string, string][] {
  const out = raw.map(([d, p]): [string, string] => [d, p])
  for (let i = 0; i < raw.length;) {
    let j = i
    while (j < raw.length && raw[j][1] === raw[i][1]) j++
    const around = i > 0 && j < raw.length && raw[i - 1][1] === raw[j][1] ? raw[j][1] : null
    if (around && j - i <= BLIP && raw.slice(i, j).every(([d]) => partyOk(around, wp(d))))
      for (let x = i; x < j; x++) out[x][1] = around
    i = j
  }
  return out
}
