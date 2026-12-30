import { useId } from 'react'

import styles from './Rank.module.css'

const TOP = 22
const BOTTOM = 124
const GLASS = 'M12 14H104L95 116Q94 126 84 126H32Q22 126 21 116Z'
const wave = (y: number, height: number) => `M0 ${y}q14 -${height} 29 0t29 0t29 0t29 0V136H0Z`

/** Glass filled with coffee by `share` (0–1). Decorative: the numbers are always written next to it. */
export function CoffeeCup({ share, size }: { share: number; size: number }) {
  const clip = 'cup' + useId().replace(/\W/g, '')
  const y = Math.round(BOTTOM - (BOTTOM - TOP) * Math.min(1, Math.max(0.06, share)))
  return (
    <svg className={styles.cup} aria-hidden="true" width={size} viewBox="0 0 140 136" fill="none" stroke="currentColor">
      <clipPath id={clip}><path d={GLASS} /></clipPath>
      <path d="M102 40h10a18 18 0 0 1 0 44h-13" strokeWidth="7" />
      <path d={GLASS} fill="currentColor" fillOpacity="0.2" stroke="none" />
      <g clipPath={`url(#${clip})`} stroke="none">
        <g className={styles.pour}>
          <path d={wave(y, 9)} fill="#E9B98C" />
          <path d={wave(y + 9, 7)} fill="#3A2116" />
        </g>
      </g>
      <path d={GLASS} strokeWidth="5" strokeLinejoin="round" />
    </svg>
  )
}
