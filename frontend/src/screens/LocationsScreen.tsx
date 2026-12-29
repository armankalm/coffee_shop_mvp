import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { ApiError } from '../api/client'
import type { CoffeeShopDto } from '../api/shops'
import { getShopsGroupedByCity } from '../api/shops'
import { Icon, SkeletonRows } from '../components'
import { useShop } from '../shop/ShopContext'
import { formatDistance, getPosition, sortByDistance, type Point } from '../shop/geo'
import { isShopOpen, shopStatusLabel } from '../shop/shopStatus'
import { NearestShopSheet } from './NearestShopSheet'
import styles from './Cream.module.css'

/** Farther than this «Заказать здесь?» makes no sense. */
const SUGGEST_WITHIN_KM = 50

type ShopRowProps = {
  shop: CoffeeShopDto
  selected: boolean
  /** Set in the «nearest first» list, where shops of different cities are mixed. */
  nearby?: { km: number | null }
  onChoose: (shop: CoffeeShopDto) => void
}

function ShopRow({ shop, selected, nearby, onChoose }: ShopRowProps) {
  const open = isShopOpen(shop)
  return (
    <button
      className={styles.shopRow}
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={() => onChoose(shop)}
    >
      <span className={styles.optIcon}>
        <Icon name={selected ? 'check' : 'pin'} />
      </span>
      <span className={styles.shopRowBody}>
        <b>{shop.branding?.name && shop.branding.name !== shop.name ? shop.branding.name + ' · ' : ''}{shop.name}</b>
        <span>{nearby ? `${shop.city.name}, ${shop.address}` : shop.address}</span>
        <span className={open ? styles.statusOpen : styles.statusClosed}>
          {open ? null : <Icon name="clock" size={14} style={{ verticalAlign: -2, marginRight: 4 }} />}
          {shopStatusLabel(shop)}
        </span>
      </span>
      {nearby?.km != null ? <span className={styles.shopDistance}>{formatDistance(nearby.km)}</span> : null}
      <Icon name="right" size={18} className={styles.chevron} />
    </button>
  )
}

export function LocationsScreen() {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const { shop: selectedShop, selectShop } = useShop()

  const [shopsByCity, setShopsByCity] = useState<Record<string, CoffeeShopDto[]> | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState<Point | null>(null)
  const [suggestionClosed, setSuggestionClosed] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    getShopsGroupedByCity()
      .then((data) => {
        if (!cancelled) setShopsByCity(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Не удалось загрузить кофейни.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const hasCoordinates = Object.values(shopsByCity ?? {}).some((shops) => shops.some((shop) => shop.latitude != null))

  // Offer the nearest shop right away: the browser itself asks for permission the first time.
  useEffect(() => {
    if (!hasCoordinates) return
    let cancelled = false
    getPosition()
      .then((point) => {
        if (!cancelled) setPosition(point)
      })
      .catch(() => undefined) // Nobody pressed anything, so no error: the button is still there.
    return () => {
      cancelled = true
    }
  }, [hasCoordinates])

  async function locate() {
    setLocating(true)
    setLocateError(null)
    try {
      setPosition(await getPosition())
    } catch (err) {
      setLocateError(err instanceof Error ? err.message : 'Не удалось определить местоположение.')
    } finally {
      setLocating(false)
    }
  }

  const filteredShopsByCity = useMemo(() => {
    if (!shopsByCity) return null
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) return shopsByCity

    const filtered: Record<string, CoffeeShopDto[]> = {}
    for (const [city, shops] of Object.entries(shopsByCity)) {
      const matches = shops.filter(
        (shop) =>
          shop.branding?.name.toLowerCase().includes(trimmed) ||
          shop.name.toLowerCase().includes(trimmed) ||
          shop.address.toLowerCase().includes(trimmed),
      )
      if (matches.length > 0) filtered[city] = matches
    }
    return filtered
  }, [shopsByCity, query])

  const nearest =
    position && hasCoordinates && filteredShopsByCity
      ? sortByDistance(Object.values(filteredShopsByCity).flat(), position)
      : null

  // Only a shop that takes orders now, and not the one already chosen.
  const closest = position
    ? sortByDistance(Object.values(shopsByCity ?? {}).flat().filter(isShopOpen), position)[0]
    : undefined
  const suggestion =
    !suggestionClosed && !query && closest?.km != null && closest.km <= SUGGEST_WITHIN_KM && closest.shop.id !== selectedShop?.id
      ? { shop: closest.shop, km: closest.km }
      : null

  function choose(shop: CoffeeShopDto) {
    selectShop(shop)
    navigate(from && from !== '/locations' ? from : '/home', { replace: Boolean(from) })
  }

  return (
    <section className={styles.screen} aria-labelledby="locations-title">
      <div className={styles.locationCover}>
        {selectedShop ? (
          <button className={styles.iconButton} type="button" aria-label="Назад" onClick={() => navigate(from ?? '/home')}>
            <Icon name="left" />
          </button>
        ) : null}
        <h1 className={styles.pageTitle} id="locations-title">Где заберёте заказ?</h1>
      </div>

      <label className={styles.search}>
        <Icon name="search" />
        <input
          type="search"
          placeholder="Название или адрес"
          aria-label="Поиск кофейни"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      {hasCoordinates && !position ? (
        <button
          className={`${styles.btn} ${styles.btnSecondary}`}
          type="button"
          disabled={locating}
          onClick={() => void locate()}
        >
          <Icon name="pin" size={18} />
          {locating ? 'Определяем, где вы…' : 'Найти ближайшую'}
        </button>
      ) : null}
      {locateError ? (
        <p className={styles.alert} role="alert">
          <Icon name="alert" size={16} />
          {locateError}
        </p>
      ) : null}

      {isLoading ? <SkeletonRows label="Загружаем кофейни…" count={4} trailing={false} /> : null}
      {error ? (
        <p className={styles.alert} role="alert">
          <Icon name="alert" size={16} />
          {error}
        </p>
      ) : null}

      {nearest && nearest.length > 0 ? (
        <section className={styles.section} aria-labelledby="nearest-title">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="nearest-title">
              Сначала ближайшие
            </h2>
          </div>
          <div className={styles.shopGrid}>
            {nearest.map(({ shop, km }) => (
              <ShopRow
                key={shop.id}
                shop={shop}
                selected={selectedShop?.id === shop.id}
                nearby={{ km }}
                onChoose={choose}
              />
            ))}
          </div>
        </section>
      ) : null}

      {!nearest &&
        filteredShopsByCity &&
        Object.entries(filteredShopsByCity).map(([city, shops]) => (
          <section className={styles.section} aria-labelledby={`city-${shops[0]?.city.id ?? city}-title`} key={city}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle} id={`city-${shops[0]?.city.id ?? city}-title`}>
                {city}
              </h2>
            </div>
            <div className={styles.shopGrid}>
              {shops.map((shop) => (
                <ShopRow key={shop.id} shop={shop} selected={selectedShop?.id === shop.id} onChoose={choose} />
              ))}
            </div>
          </section>
        ))}

      {filteredShopsByCity && Object.keys(filteredShopsByCity).length === 0 ? (
        <p className={styles.muted}>Ничего не найдено.</p>
      ) : null}

      {suggestion ? (
        <NearestShopSheet
          shop={suggestion.shop}
          km={suggestion.km}
          onConfirm={() => choose(suggestion.shop)}
          onClose={() => setSuggestionClosed(true)}
        />
      ) : null}
    </section>
  )
}
