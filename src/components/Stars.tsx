import type * as React from 'react'
import { useId, useState } from 'react'
import { ratingText } from '../lib'

const STAR_PATH =
  'M12 2.4l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.42l-5.88 3.09 1.12-6.55L2.48 9.32l6.58-.96z'

type Props = {
  value: number | null
  onChange?: (value: number | null) => void
  size?: number
  label?: string
  compact?: boolean
}

export function Stars({ value, onChange, size = 18, label = 'Rating', compact = false }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const shown = hover ?? value ?? 0
  const interactive = Boolean(onChange)

  const setFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!onChange) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    const next = Math.max(0.5, Math.ceil(ratio * 10) / 2)
    setHover(next)
  }

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!onChange) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    onChange(Math.max(0.5, Math.ceil(ratio * 10) / 2))
  }

  const handleKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onChange) return
    const current = value ?? 0
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      onChange(Math.min(5, current + 0.5))
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      onChange(Math.max(0.5, current - 0.5))
    } else if (event.key === 'Home') {
      event.preventDefault()
      onChange(0.5)
    } else if (event.key === 'End') {
      event.preventDefault()
      onChange(5)
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onChange(null)
    }
  }

  const stars = (
    <div
      className={`stars ${interactive ? 'stars-interactive' : ''}`}
      role={interactive ? 'slider' : 'img'}
      aria-label={interactive ? label : `${label}: ${ratingText(value)}`}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? 5 : undefined}
      aria-valuenow={interactive ? value ?? 0 : undefined}
      aria-valuetext={interactive ? ratingText(value) : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={interactive ? handleKey : undefined}
      onClick={interactive ? handleClick : undefined}
      onPointerMove={interactive ? setFromPointer : undefined}
      onPointerLeave={interactive ? () => setHover(null) : undefined}
      onBlur={interactive ? () => setHover(null) : undefined}
      style={{ ['--star-size' as string]: `${size}px` }}
    >
      {[0, 1, 2, 3, 4].map((index) => {
        const fraction = Math.min(1, Math.max(0, shown - index))
        return (
          <svg key={index} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="star">
            <defs>
              <clipPath id={`${id}-${index}`}>
                <rect x="0" y="0" width={24 * fraction} height="24" />
              </clipPath>
            </defs>
            <path d={STAR_PATH} className="star-base" />
            <path d={STAR_PATH} className="star-fill" clipPath={`url(#${id}-${index})`} />
          </svg>
        )
      })}
    </div>
  )

  if (!interactive) {
    return (
      <span className={`rating ${compact ? 'rating-compact' : ''}`}>
        {stars}
        {!compact && <span className="rating-number">{value ? value.toFixed(1).replace(/\.0$/, '') : '—'}</span>}
      </span>
    )
  }

  return (
    <div className="rating-editor">
      {stars}
      <span className="rating-number">{value ? value.toFixed(1).replace(/\.0$/, '') : 'not rated'}</span>
      {value && (
        <button type="button" className="link-button tiny" onClick={() => onChange?.(null)}>
          clear
        </button>
      )}
    </div>
  )
}
