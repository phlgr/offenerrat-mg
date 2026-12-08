/** Geometry of the seat chart ("Der Rat heute"): a hemicycle of ROWS concentric arcs in a W-wide viewBox. */
export const W = 360
export const R0 = 70
export const R1 = 170
export const ROWS = 5
export const SEAT_R = 7

/** Seats on concentric arcs, more on the longer outer rows, sorted left to right so that each Fraktion fills a wedge. */
export function layout(n: number) {
  const radii = Array.from({ length: ROWS }, (_, i) => R0 + ((R1 - R0) * i) / (ROWS - 1))
  const sum = radii.reduce((a, r) => a + r, 0)
  // largest remainder: floor each row's share, then hand the leftover seats to the rows that lost the most
  const exact = radii.map(r => (n * r) / sum)
  const counts = exact.map(Math.floor)
  const byRemainder = exact.map((_, i) => i).sort((a, b) => exact[b] - counts[b] - (exact[a] - counts[a]))
  const left = n - counts.reduce((a, c) => a + c, 0)
  for (let k = 0; k < left; k++) counts[byRemainder[k]]++
  const pts = radii.flatMap((r, i) =>
    Array.from({ length: counts[i] }, (_, j) => {
      // a row with a single seat puts it at the top of the arc
      const a = counts[i] === 1 ? Math.PI / 2 : Math.PI - (Math.PI * j) / (counts[i] - 1)
      return { a, r, x: W / 2 + r * Math.cos(a), y: R1 + SEAT_R + 2 - r * Math.sin(a) }
    }),
  )
  return pts.sort((p, q) => q.a - p.a || p.r - q.r)
}
