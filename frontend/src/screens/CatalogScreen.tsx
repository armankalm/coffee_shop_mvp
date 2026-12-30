import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'

import { ApiError } from '../api/client'
import type { ProductDto } from '../api/products'
import { getProducts } from '../api/products'
import { Icon, SkeletonRows } from '../components'
import { ProductPhoto } from '../components/ProductPhoto'
import { useFavorites } from '../favorites/FavoritesContext'
import { formatMoney } from '../format'
import { orderableToppings } from '../menu/toppingGroups'
import { useQuickAdd } from '../menu/useQuickAdd'
import { useShop } from '../shop/ShopContext'
import { ShopLine } from './ShopLine'
import styles from './Cream.module.css'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; products: ProductDto[] }

type MenuSection = { code: string; title: string; products: ProductDto[] }

function sectionId(code: string) {
  return `menu-section-${code}`
}

export function MenuRow({ product }: { product: ProductDto }) {
  const { add, decrease, quantityOf } = useQuickAdd()
  const quantity = quantityOf(product.id)
  const hasOptions = orderableToppings(product).length > 0
  const priceLabel = hasOptions ? `от ${formatMoney(product.basePrice)}` : formatMoney(product.basePrice)

  return (
    <article className={`${styles.item} ${product.available ? '' : styles.unavailable}`}>
      <Link className={styles.itemLink} to={`/product/${product.id}`} aria-label={`${product.name}, ${priceLabel}${product.available ? '' : ', закончилось'}`}>
        <ProductPhoto className={styles.photo} name={product.name} imagePath={product.imagePath} width={260} />
        <span className={styles.itemBody}>
          <span className={styles.itemTitle}>{product.name}</span>
          <span className={styles.itemDesc}>{product.description ?? ''}</span>
          <span className={styles.itemPrice}>{priceLabel}</span>
        </span>
      </Link>
      {!product.available ? (
        <span className={`${styles.soldOut} ${styles.soldOutCorner}`}>Закончилось</span>
      ) : quantity > 0 ? (
        <div className={styles.qty} role="group" aria-label={`${product.name}: ${quantity} в корзине`}>
          <button type="button" aria-label={`Убрать один ${product.name}`} onClick={() => decrease(product)}>
            <Icon name={quantity === 1 ? 'trash' : 'minus'} size={16} />
          </button>
          <span>{quantity}</span>
          <button type="button" aria-label={`Добавить ещё ${product.name}`} onClick={() => add(product)}>
            <Icon name="plus" size={16} />
          </button>
        </div>
      ) : (
        <button
          className={`${styles.add} ${styles.addGhost}`}
          type="button"
          aria-label={hasOptions ? `Выбрать опции: ${product.name}` : `Добавить ${product.name}`}
          onClick={() => add(product)}
        >
          <Icon name="plus" />
        </button>
      )}
    </article>
  )
}

// Keep only the most recent menu visit. A fresh navigation has a different history key.
let lastVisit: { key: string; y: number; query: string; onlyFavorites: boolean } | undefined

export function CatalogScreen() {
  const { key } = useLocation()
  const [restore] = useState(() => lastVisit?.key === key ? lastVisit : undefined)
  const { shop } = useShop()
  const { favoriteProductIds } = useFavorites()

  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [query, setQuery] = useState(restore?.query ?? '')
  const [onlyFavorites, setOnlyFavorites] = useState(restore?.onlyFavorites ?? false)
  const [params, setParams] = useSearchParams()
  const activeCode = params.get('category')

  useLayoutEffect(() => {
    if (state.status === 'ready' && restore?.y) window.scrollTo(0, restore.y)
  }, [restore, state.status])

  useLayoutEffect(() => {
    return () => {
      lastVisit = { key, y: window.scrollY, query, onlyFavorites }
    }
  }, [key, query, onlyFavorites])

  function setActiveCode(code: string | null) {
    if (activeCode !== code) setParams(code ? { category: code } : {}, { replace: true })
  }

  useEffect(() => {
    if (state.status === 'ready' && activeCode) {
      document.querySelector<HTMLElement>('[aria-controls="menu-list"][aria-selected="true"]')
        ?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
    }
  }, [activeCode, state])

  useEffect(() => {
    if (!shop) return
    let cancelled = false

    getProducts(shop.id)
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', products: data })
      })
      .catch((err) => {
        if (!cancelled) {
          setState({ status: 'error', message: err instanceof ApiError ? err.message : 'Не удалось загрузить меню.' })
        }
      })

    return () => {
      cancelled = true
    }
  }, [shop])

  const sections = useMemo<MenuSection[]>(() => {
    if (state.status !== 'ready') return []
    const needle = query.trim().toLowerCase()
    const favorites = new Set(favoriteProductIds)

    const byCategory = new Map<string, MenuSection>()
    for (const product of state.products) {
      if (onlyFavorites && !favorites.has(product.id)) continue
      if (
        needle &&
        !product.name.toLowerCase().includes(needle) &&
        !(product.description ?? '').toLowerCase().includes(needle)
      ) {
        continue
      }
      const section = byCategory.get(product.category) ?? {
        code: product.category,
        title: product.categoryNameRu,
        products: [],
      }
      section.products.push(product)
      byCategory.set(product.category, section)
    }
    // Sold out products stay in the menu, after the ones that can be ordered.
    for (const section of byCategory.values()) {
      section.products.sort((a, b) => Number(b.available) - Number(a.available))
    }
    return Array.from(byCategory.values())
  }, [state, query, onlyFavorites, favoriteProductIds])

  /** null means «Все»; also the fallback when the chosen category has nothing to show. */
  const currentCode = sections.some((section) => section.code === activeCode) ? activeCode : null
  const visibleSections = currentCode ? sections.filter((section) => section.code === currentCode) : sections

  if (!shop) {
    return <Navigate to="/locations" replace />
  }

  function selectCategory(code: string | null) {
    setActiveCode(code)
    window.scrollTo(0, 0)
  }

  function search(value: string) {
    window.scrollTo(0, 0)
    setQuery(value)
    // Search the whole menu, not just the category that happened to be open.
    setActiveCode(null)
  }

  return (
    <section className={styles.screen} aria-labelledby="catalog-title">
      <div className={styles.menuTop}>
        <div className={styles.catalogHead}>
          <h1 id="catalog-title">Меню</h1>
          <ShopLine shop={shop} />
        </div>
        <div className={styles.searchRow}>
          <label className={styles.search}>
            <Icon name="search" />
            <input
              type="search"
              placeholder="Поиск по меню"
              aria-label="Поиск по меню"
              value={query}
              onChange={(event) => search(event.target.value)}
            />
            {query ? (
              <button className={styles.searchClear} type="button" aria-label="Очистить поиск" onClick={() => search('')}>
                <Icon name="close" size={16} />
              </button>
            ) : null}
          </label>
          {favoriteProductIds.length > 0 ? (
            <button
              className={styles.iconButton}
              type="button"
              aria-label="Только избранное"
              aria-pressed={onlyFavorites}
              onClick={() => setOnlyFavorites((value) => !value)}
            >
              <Icon name="heart" />
            </button>
          ) : null}
        </div>

        {sections.length > 1 ? (
          <div className={styles.cats} role="tablist" aria-label="Категории">
            {[{ code: null, title: 'Все' }, ...sections].map(({ code, title }) => (
              <button
                aria-controls="menu-list"
                aria-selected={code === currentCode}
                className={styles.cat}
                key={code ?? 'all'}
                onClick={() => selectCategory(code)}
                role="tab"
                type="button"
              >
                {title}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {state.status === 'loading' ? <SkeletonRows label="Загружаем меню…" count={5} trailing={false} /> : null}
      {state.status === 'error' ? (
        <p className={styles.alert} role="alert">
          <Icon name="alert" size={16} />
          {state.message}
        </p>
      ) : null}

      {visibleSections.length > 0 ? (
        <div id="menu-list">
          {visibleSections.map((section) => (
            <section
              className={styles.menuSection}
              id={sectionId(section.code)}
              key={section.code}
              aria-labelledby={`${sectionId(section.code)}-title`}
            >
              <h2 className={styles.menuSectionTitle} id={`${sectionId(section.code)}-title`}>
                {section.title}
              </h2>
              <div className={styles.menuGrid}>
                {section.products.map((product) => (
                  <MenuRow key={product.id} product={product} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {state.status === 'ready' && sections.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <Icon name="search" size={28} />
          </span>
          <p className={styles.emptyTitle}>{query || onlyFavorites ? 'Ничего не нашлось' : 'Меню пока пустое'}</p>
          {query || onlyFavorites ? (
            <button
              className={`${styles.btn} ${styles.btnSecondary}`}
              type="button"
              onClick={() => {
                setQuery('')
                setOnlyFavorites(false)
              }}
            >
              Сбросить фильтры
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
