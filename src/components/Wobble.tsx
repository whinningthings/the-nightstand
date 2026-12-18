type WobbleProps = {
  seed?: number
  dashed?: boolean
  className?: string
  color?: string
  height?: number
  amplitude?: number
}

/** A rule that a human might have drawn. Slightly uneven on purpose. */
export function Wobble({
  seed = 3,
  dashed = false,
  className = '',
  color = 'currentColor',
  height = 8,
  amplitude = 1.6,
}: WobbleProps) {
  let state = (seed * 9301 + 49297) % 233280
  const rand = () => {
    state = (state * 9301 + 49297) % 233280
    return state / 233280
  }
  const width = 1000
  const step = 40
  const points: { x: number; y: number }[] = []
  for (let x = 0; x <= width; x += step) {
    const edge = x === 0 || x === width
    points.push({ x, y: 4 + (edge ? 0 : (rand() - 0.5) * amplitude * 2) })
  }
  let d = `M${points[0].x},${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    const next = points[i + 1]
    const midX = (p.x + next.x) / 2
    const midY = (p.y + next.y) / 2
    d += ` Q${p.x},${p.y} ${midX},${midY}`
  }
  const last = points[points.length - 1]
  d += ` L${last.x},${last.y}`
  return (
    <svg
      className={`wobble ${className}`}
      viewBox={`0 0 ${width} 8`}
      preserveAspectRatio="none"
      style={{ height }}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeDasharray={dashed ? '5 7' : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
