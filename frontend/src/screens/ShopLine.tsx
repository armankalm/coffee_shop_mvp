import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { getShopById, type CoffeeShopDto } from '../api/shops'
import { Icon } from '../components'
import { useShop } from '../shop/ShopContext'
import { isShopOpen, shopStatusLabel } from '../shop/shopStatus'
import styles from './Cream.module.css'

const REFRESH_INTERVAL_MS = 60_000

/** The chosen shop is kept in localStorage, so its status and hours go stale without this. */
function useFreshShop(shop: CoffeeShopDto) {
  const { selectShop } = useShop()

  useEffect(() => {
    let cancelled = false
    function refresh() {
      if (document.hidden) return
      getShopById(shop.id)
        .then((fresh) => {
          if (!cancelled && JSON.stringify(fresh) !== JSON.stringify(shop)) selectShop(fresh)
        })
        .catch(() => undefined) // The server checks again when the order is placed.
    }
    refresh()
    const intervalId = window.setInterval(refresh, REFRESH_INTERVAL_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [shop, selectShop])
}

/** «📍 Абая 52 · Открыто ▾» — the shop is a context setting in the header, not a tab (audit N1). */
export function ShopLine({ shop }: { shop: CoffeeShopDto }) {
  const location = useLocation()
  const open = isShopOpen(shop)
  const status = shopStatusLabel(shop)
  useFreshShop(shop)

  return (
    <Link
      className={styles.shopLine}
      to="/locations"
      state={{ from: location.pathname }}
      aria-label={`Кофейня: ${shop.name}, ${status}. Сменить`}
    >
      <Icon name="pin" size={16} />
      <b>{shop.name}</b>
      <span aria-hidden="true">·</span>
      <span className={open ? styles.statusOpen : styles.statusClosed}>{status}</span>
      <Icon name="down" size={16} />
    </Link>
  )
}
