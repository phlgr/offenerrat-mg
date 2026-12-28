import { Rectangle, type BarShapeProps } from 'recharts'

import { edgeOf } from '@/lib/utils'

/** A segment of a stacked bar. The party's outline sits inside it, so all segments keep the same width and gap. */
export function PartyBar(props: BarShapeProps) {
  const { x, y, width, height, fill, radius } = props
  const roomy = width > 4 && height > 4
  return (
    <>
      <Rectangle {...props} stroke="var(--card)" strokeWidth={1} />
      {roomy && (
        <Rectangle
          x={x + 1}
          y={y + 1}
          width={width - 2}
          height={height - 2}
          radius={radius}
          fill="none"
          stroke={edgeOf(fill ?? '')}
        />
      )}
    </>
  )
}
