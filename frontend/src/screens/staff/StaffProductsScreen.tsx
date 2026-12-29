import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { getShopProducts, setProductAvailability, setToppingAvailability } from '../../api/adminProducts'
import { resolveAssetUrl } from '../../api/client'
import type { ProductDto, ToppingDto } from '../../api/products'
import { useAuth } from '../../auth/AuthContext'
import { hasPermission, PRODUCTS_MANAGE_PERMISSION } from '../../auth/permissions'
import { SkeletonRows } from '../../components'
import { groupToppings } from '../../menu/toppingGroups'
import { showFallbackImage } from '../../components/imageFallback'
import { formatMoney } from '../../mocks'
import { useStaffShops } from '../../staff/useStaffShops'
import styles from './StaffProducts.module.css'

type CategoryGroup = {
  code: string
  title: string
  products: ProductDto[]
}

function groupByCategory(products: ProductDto[]): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>()
  for (const product of products) {
    let group = groups.get(product.category)
    if (!group) {
      group = { code: product.category, title: product.categoryNameRu || product.category, products: [] }
      groups.set(product.category, group)
    }
    group.products.push(product)
  }
  return [...groups.values()]
}

/** Every topping used by the shop's products: each shop has its own set. */
function shopToppings(products: ProductDto[]): ToppingDto[] {
  return [...new Map(products.flatMap((product) => product.availableToppings).map((item) => [item.id, item])).values()]
}

function StopButton({ name, stopped, busy, onClick }: { name: string; stopped: boolean; busy: boolean; onClick: () => void }) {
  const label = stopped ? 'Вернуть' : 'На стоп'
  return (
    <button
      aria-label={`${label}: ${name}`}
      className={stopped ? styles.secondaryButton : styles.dangerOutline}
      disabled={busy}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  )
}

/** Menu of a shop. Everyone on the staff keeps the stop list; editing products needs a separate permission. */
export function StaffProductsScreen() {
  const { session } = useAuth()
  const canEdit = hasPermission(session?.role, PRODUCTS_MANAGE_PERMISSION, session?.permissions)
  const { shops, selectedShopId, selectShop, loading: shopsLoading, error: shopsError } = useStaffShops()

  // Products of the shop they were loaded for; loading is derived from a shop mismatch.
  const [result, setResult] = useState<{ shopId: number; products: ProductDto[]; error: string | null } | null>(null)
  const [query, setQuery] = useState('')
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set())
  const [tab, setTab] = useState<'products' | 'toppings'>('products')
  const [stopError, setStopError] = useState<string | null>(null)

  useEffect(() => {
    if (selectedShopId == null) return
    let cancelled = false

    getShopProducts(selectedShopId)
      .then((products) => {
        if (!cancelled) setResult({ shopId: selectedShopId, products, error: null })
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          const error = loadError instanceof Error ? loadError.message : 'Не удалось загрузить товары'
          setResult({ shopId: selectedShopId, products: [], error })
        }
      })

    return () => {
      cancelled = true
    }
  }, [selectedShopId])

  /** Saves one stop-list change, then applies it to the loaded products of that shop. */
  async function saveStop(key: string, save: () => Promise<unknown>, apply: (product: ProductDto) => ProductDto) {
    const shopId = selectedShopId
    setStopError(null)
    setSavingIds((ids) => new Set(ids).add(key))
    try {
      await save()
      setResult((current) =>
        current?.shopId === shopId ? { ...current, products: current.products.map(apply) } : current,
      )
    } catch (err) {
      setStopError(err instanceof Error ? err.message : 'Не удалось изменить стоп-лист')
    } finally {
      setSavingIds((ids) => new Set([...ids].filter((id) => id !== key)))
    }
  }

  function toggleProduct({ id, available }: ProductDto) {
    void saveStop(
      `product-${id}`,
      () => setProductAvailability(id, !available),
      (product) => (product.id === id ? { ...product, available: !available } : product),
    )
  }

  function toggleTopping({ id, available }: ToppingDto) {
    if (selectedShopId == null) return
    const next = available === false
    void saveStop(
      `topping-${id}`,
      () => setToppingAvailability(selectedShopId, id, next),
      (product) => ({
        ...product,
        availableToppings: product.availableToppings.map((item) => (item.id === id ? { ...item, available: next } : item)),
      }),
    )
  }

  const loading = selectedShopId != null && result?.shopId !== selectedShopId
  const products = useMemo(() => (loading ? [] : (result?.products ?? [])), [loading, result])
  const error = loading ? null : (result?.error ?? null)

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = needle ? products.filter((product) => product.name.toLowerCase().includes(needle)) : products
    return groupByCategory(filtered)
  }, [products, query])

  const toppingGroups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return groupToppings(shopToppings(products).filter((topping) => topping.name.toLowerCase().includes(needle)))
  }, [products, query])
  const isEmpty = tab === 'products' ? groups.length === 0 : toppingGroups.length === 0

  return (
    <main className={styles.screen}>
      <header className={styles.header}>
        <div className={styles.headerTitle}>
          <Link className={styles.back} to="/staff">
            ← Назад
          </Link>
          <h1 className={styles.title}>{canEdit ? 'Меню' : 'Стоп-лист'}</h1>
        </div>
        {canEdit && selectedShopId != null ? (
          <Link className={styles.primaryLink} to={`/staff/products/new?shopId=${selectedShopId}`}>
            + Новый товар
          </Link>
        ) : null}
      </header>

      <section className={styles.toolbar}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Кофейня</span>
          {shopsError ? (
            <p className={styles.error} role="alert">
              {shopsError}
            </p>
          ) : (
            <select
              className={styles.input}
              value={selectedShopId ?? ''}
              onChange={(event) => selectShop(Number(event.target.value))}
              disabled={shopsLoading || shops.length === 0}
            >
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
          )}
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Поиск</span>
          <input
            className={styles.input}
            type="search"
            placeholder={tab === 'products' ? 'Название товара' : 'Название добавки'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </section>

      <div className={styles.tabs} role="group" aria-label="Что показать">
        <button aria-pressed={tab === 'products'} onClick={() => setTab('products')} type="button">
          Товары
        </button>
        <button aria-pressed={tab === 'toppings'} onClick={() => setTab('toppings')} type="button">
          Добавки
        </button>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {stopError ? (
        <p className={styles.error} role="alert">
          {stopError}
        </p>
      ) : null}

      {!shopsLoading && shops.length === 0 ? <p className={styles.hint}>Вам не назначена ни одна кофейня.</p> : null}
      {loading ? <SkeletonRows label="Загружаем товары…" count={6} /> : null}
      {!loading && selectedShopId != null && isEmpty && !error ? (
        <p className={styles.hint}>{query ? 'Ничего не найдено.' : tab === 'products' ? 'В этой кофейне пока нет товаров.' : 'У товаров этой кофейни нет добавок.'}</p>
      ) : null}

      {!loading && tab === 'products'
        ? groups.map((group) => (
            <section key={group.code} className={styles.group}>
              <h2 className={styles.groupTitle}>{group.title}</h2>
              <ul className={styles.list}>
                {group.products.map((product) => {
                  const image = resolveAssetUrl(product.imagePath)
                  const info = (
                    <>
                      {image ? (
                        <img className={styles.thumb} src={image} alt="" loading="lazy" onError={showFallbackImage} />
                      ) : (
                        <span className={styles.thumbEmpty} aria-hidden="true">
                          ☕
                        </span>
                      )}
                      <span className={styles.rowName}>{product.name}</span>
                      {!product.available ? <span className={styles.stopBadge}>На стопе</span> : null}
                      <span className={styles.rowPrice}>{formatMoney(product.basePrice)}</span>
                    </>
                  )
                  return (
                    <li className={styles.stopRow} key={product.id}>
                      {canEdit ? (
                        <Link className={styles.row} to={`/staff/products/${product.id}`}>
                          {info}
                        </Link>
                      ) : (
                        <div className={styles.row}>{info}</div>
                      )}
                      <StopButton
                        name={product.name}
                        stopped={!product.available}
                        busy={savingIds.has(`product-${product.id}`)}
                        onClick={() => toggleProduct(product)}
                      />
                    </li>
                  )
                })}
              </ul>
            </section>
          ))
        : null}

      {!loading && tab === 'toppings'
        ? toppingGroups.map((group) => (
            <section key={group.title} className={styles.group}>
              <h2 className={styles.groupTitle}>{group.title}</h2>
              <ul className={styles.list}>
                {group.toppings.map((topping) => (
                  <li className={styles.stopRow} key={topping.id}>
                    <div className={styles.row}>
                      <span className={styles.rowName}>{topping.name}</span>
                      {topping.available === false ? <span className={styles.stopBadge}>На стопе</span> : null}
                      <span className={styles.rowPrice}>{formatMoney(topping.price)}</span>
                    </div>
                    <StopButton
                      name={topping.name}
                      stopped={topping.available === false}
                      busy={savingIds.has(`topping-${topping.id}`)}
                      onClick={() => toggleTopping(topping)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        : null}
    </main>
  )
}
