import { useEffect, useRef } from 'react'

import type { CoffeeShopDto } from '../api/shops'
import { Icon } from '../components'
import { formatDistance } from '../shop/geo'
import { shopStatusLabel } from '../shop/shopStatus'
import styles from './Cream.module.css'

type Props = {
  shop: CoffeeShopDto
  km: number
  onConfirm: () => void
  onClose: () => void
}

/** «Заказать здесь?» — offers the nearest open shop. */
export function NearestShopSheet({ shop, km, onConfirm, onClose }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sheetRef.current?.focus()
  }, [])

  return (
    <>
      <div className={styles.dim} onClick={onClose} aria-hidden="true" />
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nearest-sheet-title"
        tabIndex={-1}
        ref={sheetRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
      >
        <div className={styles.grab} aria-hidden="true" />
        <h2 className={styles.sheetTitle} id="nearest-sheet-title">
          Заказать здесь?
        </h2>
        <div className={styles.optRow}>
          <span className={styles.optIcon}>
            <Icon name="pin" />
          </span>
          <span>
            {shop.name}
            <small>
              {shop.city.name}, {shop.address}
            </small>
            <small>
              {formatDistance(km)} от вас · {shopStatusLabel(shop)}
            </small>
          </span>
        </div>
        <div className={styles.sheetActions}>
          <button className={`${styles.btn} ${styles.btnPrimary} ${styles.btnBlock}`} type="button" onClick={onConfirm}>
            Да, заказать здесь
          </button>
          <button className={`${styles.btn} ${styles.btnGhost}`} type="button" onClick={onClose}>
            Выбрать другую
          </button>
        </div>
      </div>
    </>
  )
}
