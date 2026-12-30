import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import type { Progress } from '../api/ranks'
import screen from '../screens/Cream.module.css'
import { CoffeeCup } from './CoffeeCup'
import { canOrder, usePickReward } from './pickedReward'
import styles from './Rank.module.css'
import { RewardPhoto } from './RewardPhoto'

const BEANS = [
  [48, 90, 30, 13], [110, 48, -40, 10], [300, 56, 20, 14], [348, 130, -25, 11],
  [36, 210, -60, 11], [356, 250, 50, 13], [204, 34, 15, 12], [22, 150, -15, 10],
] as const

/** Full-screen greeting shown once after the guest reaches a new level. */
export function LevelUp({ data, onClose }: { data: Progress; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const pick = usePickReward()
  const perk = data.local?.offers.find((o) => o.perk.tier === data.tier && o.state === 'READY')?.perk

  useEffect(() => {
    const before = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      if (before instanceof HTMLElement) before.focus()
    }
  }, [])

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') onClose()
    if (event.key !== 'Tab') return
    // Keep the focus inside: the page behind is fully covered.
    const buttons = [...ref.current!.querySelectorAll('button')]
    const edge = event.shiftKey ? buttons[0] : buttons.at(-1)
    if (document.activeElement === edge || document.activeElement === ref.current) {
      event.preventDefault()
      ;(event.shiftKey ? buttons.at(-1) : buttons[0])?.focus()
    }
  }

  return createPortal(
    <div className={styles.levelUp} role="dialog" aria-modal="true" aria-labelledby="level-up-title" tabIndex={-1}
      ref={ref} onKeyDown={onKeyDown}>
      <svg className={styles.beans} aria-hidden="true" width="390" height="400" viewBox="0 0 390 400">
        {BEANS.map(([x, y, turn, r], i) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
            <ellipse rx={r} ry={r * 0.68} fill="currentColor" fillOpacity={i % 2 ? 1 : 0.55} />
            <path d={`M${-r * 0.8} 0q${r * 0.4} ${-r * 0.4} ${r * 0.8} 0t${r * 0.8} 0`} fill="none" stroke="var(--accent)" strokeWidth="2" />
          </g>
        ))}
      </svg>
      <div className={styles.levelUpHead}>
        <CoffeeCup share={1} size={210} />
        <p>Новый уровень: {data.tier} из {data.tiers.length}</p>
        <h2 id="level-up-title">{data.tiers[data.tier - 1]?.name}</h2>
      </div>
      <div className={styles.levelUpActions}>
        {perk && (
          <div className={styles.goal}>
            <RewardPhoto perk={perk} />
            <span>
              <strong>{perk.title}</strong>
              <small>{canOrder(perk) ? 'Добавьте в заказ или покажите QR на кассе' : 'Покажите QR на кассе'}</small>
            </span>
          </div>
        )}
        {perk && canOrder(perk) ? (
          <>
            <button type="button" className={styles.levelUpMain} onClick={() => { onClose(); pick(perk) }}>Забрать награду</button>
            <button type="button" className={styles.levelUpLater} onClick={onClose}>Позже</button>
          </>
        ) : <button type="button" className={`${styles.levelUpMain} ${screen.btnBlock}`} onClick={onClose}>Отлично</button>}
      </div>
    </div>,
    document.body,
  )
}
