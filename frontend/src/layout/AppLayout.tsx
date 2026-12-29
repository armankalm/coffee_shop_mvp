import { useLayoutEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom'

import { variables } from '../branding/theme'
import { useCart } from '../cart/CartContext'
import { Icon } from '../components'
import { classNames } from '../components/classNames'
import { formatMoney, pluralPositions } from '../format'
import { useShop } from '../shop/ShopContext'
import { ToastProvider } from '../toast/ToastContext'
import { BottomNav } from './BottomNav'
import styles from './AppLayout.module.css'

const ROUTES_WITHOUT_NAV = [/^\/login/, /^\/auth\//, /^\/product\//]
/** Screens that show the floating «N позиций · Оформить» bar above the tab bar. */
const ROUTES_WITH_CART_BAR = [/^\/$/, /^\/home$/, /^\/catalog$/]

export function AppLayout() {
  const location = useLocation()
  const navigation = useNavigationType()
  const previousPath = useRef('')
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (previousPath.current === location.pathname) return
    previousPath.current = location.pathname
    if (window.scrollY) window.scrollTo(0, 0)
    const page = content.current
    if (!page?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Leave the fixed checkout and navigation anchored to the viewport.
    const fade = page.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
    const parts = Array.from(page.querySelectorAll<HTMLElement>(':scope > section > *'))
      .filter(node => !['sticky', 'fixed'].includes(getComputedStyle(node).position))
      .map(node => node.animate(
        [{ translate: navigation === 'POP' ? '-14px 0' : '0 16px' }, { translate: '0 0' }],
        { duration: 340, easing: 'cubic-bezier(.2,.8,.25,1)' },
      ))
    return () => {
      fade.cancel()
      parts.forEach(part => part.cancel())
    }
  }, [location.pathname, navigation])

  const { shop } = useShop()
  const { lines } = useCart()

  // Variant B «Cream» is the customer theme; kitchen/staff screens live outside this layout.
  const theme = /^\/(login|auth|locations)(\/|$)/.test(location.pathname) ? null : shop?.branding?.theme
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = 'cream'
    const colors = theme ? variables(theme) : {}
    for (const [key, value] of Object.entries(colors)) root.style.setProperty(key, value)
    return () => {
      for (const key of Object.keys(colors)) root.style.removeProperty(key)
      delete root.dataset.theme
    }
  }, [theme])

  const showNav = !ROUTES_WITHOUT_NAV.some((pattern) => pattern.test(location.pathname))
  const shopLines = shop ? lines.filter((line) => line.shopId === shop.id) : []
  const itemCount = shopLines.reduce((sum, line) => sum + line.quantity, 0)
  const total = shopLines.reduce((sum, line) => sum + (line.basePrice + line.toppingsPrice) * line.quantity, 0)
  const showCartBar = showNav && itemCount > 0 && ROUTES_WITH_CART_BAR.some((pattern) => pattern.test(location.pathname))

  return (
    <ToastProvider>
      <main className={classNames('safe-area', styles.app)}>
        <div className={styles.shell}>
          <div
            ref={content}
            className={classNames(
              styles.content,
              showNav ? styles.contentWithNav : undefined,
              showCartBar ? styles.contentWithCartBar : undefined,
            )}
          >
            <Outlet />
          </div>
        </div>
        {showCartBar ? (
          <Link className={styles.cartBar} to="/cart">
            <span>{pluralPositions(itemCount)}</span>
            <span className={styles.cartBarAction}>
              Оформить · {formatMoney(total)}
              <Icon name="right" size={18} />
            </span>
          </Link>
        ) : null}
        {showNav ? <BottomNav cartCount={itemCount} /> : null}
      </main>
    </ToastProvider>
  )
}
