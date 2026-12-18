import type { ReactNode } from 'react'

type Props = {
  className?: string
  size?: number
  title?: string
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

function Frame({ children, size = 120, className = '', title }: Props & { children: ReactNode }) {
  return (
    <svg
      className={`creature ${className}`}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** A moth, because every lamp needs one. */
export function Moth({ className, size, title = 'A small moth' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M53 36c-8-10-17-15-24-16M67 36c8-10 17-15 24-16" />
        <path d="M45 26c-2-3-5-5-8-6M41 31c-3-2-6-3-9-3M75 26c2-3 5-5 8-6M79 31c3-2 6-3 9-3" opacity=".8" />
        <ellipse cx="60" cy="61" rx="5" ry="19" />
        <circle cx="60" cy="40" r="5.5" />
        <path d="M54 50c-14-13-31-16-37-4-6 13 10 25 34 22Z" />
        <path d="M66 50c14-13 31-16 37-4 6 13-10 25-34 22Z" />
        <path d="M55 68c-12 6-21 17-16 26 5 8 15-1 21-14Z" />
        <path d="M65 68c12 6 21 17 16 26-5 8-15-1-21-14Z" />
        <path d="M57 55h6M57 63h6M57 71h6" opacity=".55" />
      </g>
      <circle cx="30" cy="52" r="5.5" fill="var(--amber)" opacity=".9" />
      <circle cx="90" cy="52" r="5.5" fill="var(--amber)" opacity=".9" />
      <circle cx="30" cy="52" r="2" fill="var(--bg)" opacity=".55" />
      <circle cx="90" cy="52" r="2" fill="var(--bg)" opacity=".55" />
    </Frame>
  )
}

export function Frog({ className, size, title = 'A frog' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M33 88c-4-17 8-31 27-31s31 14 27 31" />
        <path d="M20 100c0-5 4-8 9-8h62c5 0 9 3 9 8" opacity=".8" />
        <ellipse cx="47" cy="53" rx="10" ry="9" />
        <ellipse cx="73" cy="53" rx="10" ry="9" />
        <path d="M52 66c5 4 11 4 16 0" />
        <path d="M45 88c-1 6-5 9-11 10M75 88c1 6 5 9 11 10" />
        <path d="M38 96c-6 3-13 3-18 0M82 96c6 3 13 3 18 0" opacity=".8" />
        <path d="M53 78c4 2 10 2 14 0" opacity=".5" />
      </g>
      <circle cx="47" cy="53" r="3.4" fill="currentColor" />
      <circle cx="73" cy="53" r="3.4" fill="currentColor" />
      <circle cx="48" cy="52" r="1" fill="var(--bg)" />
      <circle cx="74" cy="52" r="1" fill="var(--bg)" />
      <path d="M56 96c2-4 6-4 8 0" fill="none" stroke="var(--amber)" strokeWidth="2" strokeLinecap="round" />
    </Frame>
  )
}

export function Snail({ className, size, title = 'A snail' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M16 96h66c10 0 16-6 16-14" />
        <path d="M16 96c-2-5 2-9 7-9h9" opacity=".8" />
        <path d="M82 64c0 8-5 14-13 14" />
        <path d="M42 82c-10-2-16-11-16-22 0-14 11-25 25-25 12 0 21 9 21 20 0 9-7 16-16 16-7 0-12-5-12-12 0-6 5-10 10-10 4 0 8 3 8 7 0 3-2 5-5 5-2 0-4-1-4-4" />
        <path d="M82 64c0-8 4-10 8-10M88 54c-1-6 2-11 7-13M92 58c3-4 8-5 12-4" />
        <path d="M22 92c2-2 5-2 7 0" opacity=".65" />
      </g>
      <circle cx="96" cy="51" r="2" fill="currentColor" />
      <circle cx="60" cy="54" r="2.4" fill="var(--amber)" opacity=".8" />
    </Frame>
  )
}

export function Owl({ className, size, title = 'An owl' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M40 44c-5-11-4-18 2-22l9 10M80 44c5-11 4-18-2-22l-9 10" />
        <path d="M60 32c16 0 27 14 27 32 0 19-12 30-27 30S33 83 33 64c0-18 11-32 27-32Z" />
        <path d="M46 56c0-6 4-10 9-10s9 4 9 10-4 10-9 10-9-4-9-10ZM56 56c0-6 4-10 9-10s9 4 9 10-4 10-9 10-9-4-9-10Z" opacity=".9" />
        <path d="M60 66l4 7h-8Z" />
        <path d="M42 88c4 5 10 6 15 3M78 88c-4 5-10 6-15 3" opacity=".7" />
        <path d="M44 96v8M76 96v8M40 104h9M71 104h9" />
        <path d="M24 108h72" opacity=".5" />
      </g>
      <circle cx="55" cy="56" r="3" fill="currentColor" />
      <circle cx="74" cy="56" r="3" fill="currentColor" />
      <path d="M55 68c3 3 7 3 10 0" fill="none" stroke="var(--amber)" strokeWidth="1.8" strokeLinecap="round" />
    </Frame>
  )
}

/** A fox, peeking over the edge of whatever you put it in. */
export function Fox({ className, size, title = 'A fox' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M38 96c-4-12-2-24 6-34l8 8 8-12 8 12 8-8c8 10 10 22 6 34" />
        <path d="M54 60c2-4 10-4 12 0" />
        <path d="M46 76c2-4 8-4 10 0M64 76c2-4 8-4 10 0" />
        <path d="M56 86l4 3 4-3" />
        <path d="M60 89v4" opacity=".7" />
        <path d="M44 88l-10 2M44 92l-9 4M76 88l10 2M76 92l9 4" opacity=".55" />
        <path d="M26 108h68" opacity=".45" />
      </g>
      <path d="M55 72c2 1 3 1 5 0M65 72c2 1 3 1 5 0" fill="none" stroke="var(--amber)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="60" cy="86" r="2.2" fill="var(--amber)" />
    </Frame>
  )
}

/** A cat, also peeking. Cats are professionals at this. */
export function Cat({ className, size, title = 'A cat' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M36 92c-2-14 2-28 11-36l9 9 8-14 8 14 9-9c9 8 13 22 11 36" />
        <path d="M42 78c3-4 8-4 11 0M67 78c3-4 8-4 11 0" />
        <path d="M58 88h4" />
        <path d="M60 88v3" opacity=".7" />
        <path d="M38 86H24M38 91H25M82 86h14M82 91h13" opacity=".5" />
        <path d="M22 100h76" opacity=".45" />
      </g>
      <circle cx="47.5" cy="78" r="2.2" fill="currentColor" />
      <circle cx="72.5" cy="78" r="2.2" fill="currentColor" />
      <path d="M57 93c2 2 4 2 6 0" fill="none" stroke="var(--amber)" strokeWidth="1.7" strokeLinecap="round" />
    </Frame>
  )
}

export function Mushrooms({ className, size, title = 'A few mushrooms' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M43 92c0-10 1-17 3-23M68 96c-1-12-2-22-2-30" />
        <path d="M30 70c0-11 9-19 21-19s21 8 21 19c0 3-3 5-7 5H37c-4 0-7-2-7-5Z" />
        <path d="M55 82c0-13 6-22 17-22 10 0 17 8 17 18 0 3-2 4-5 4H55Z" />
        <path d="M20 96h80" opacity=".4" />
      </g>
      <circle cx="43" cy="62" r="2.6" fill="var(--amber)" opacity=".85" />
      <circle cx="58" cy="58" r="2" fill="var(--amber)" opacity=".7" />
      <circle cx="72" cy="72" r="2.2" fill="var(--amber)" opacity=".85" />
      <circle cx="83" cy="70" r="1.6" fill="var(--amber)" opacity=".6" />
    </Frame>
  )
}

export function Raven({ className, size, title = 'A raven' }: Props) {
  return (
    <Frame className={className} size={size} title={title}>
      <g {...stroke}>
        <path d="M48 96c-3-16 1-30 12-40 7-7 16-11 24-13l-5 12" />
        <path d="M52 60c4-10 12-18 24-21 10-2 17 2 19 10 2 7-2 13-11 16-4 1-8 2-11 4" />
        <path d="M91 47l14 2-12 7" />
        <path d="M66 68c-3 8-7 17-14 22l20-2" opacity=".8" />
        <path d="M50 94l-4 10M58 94l1 10M43 104h9M56 104h9" />
        <path d="M30 110h66" opacity=".45" />
      </g>
      <circle cx="84" cy="42" r="2.2" fill="var(--amber)" />
      <path d="M44 98c2 3 6 3 8 0" fill="none" stroke="var(--amber)" strokeWidth="1.7" strokeLinecap="round" />
    </Frame>
  )
}

export const CREATURES = { Moth, Frog, Snail, Owl, Fox, Cat, Mushrooms, Raven }
