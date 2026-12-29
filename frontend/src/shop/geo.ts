import type { CoffeeShopDto } from '../api/shops'

export type Point = { latitude: number; longitude: number }

const EARTH_RADIUS_KM = 6371

/** Asks the browser for the position. It stays on the device: distances are computed here. */
export function getPosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Браузер не умеет определять местоположение.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? 'Нет доступа к геопозиции. Разрешите его в настройках браузера.'
              : 'Не удалось определить местоположение. Попробуйте ещё раз.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  })
}

export function distanceKm(from: Point, to: Point) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const a =
    Math.sin(rad(to.latitude - from.latitude) / 2) ** 2 +
    Math.cos(rad(from.latitude)) *
      Math.cos(rad(to.latitude)) *
      Math.sin(rad(to.longitude - from.longitude) / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Distance to a shop, or null when its coordinates are not filled in. */
export function shopDistance(from: Point, shop: CoffeeShopDto) {
  if (shop.latitude == null || shop.longitude == null) return null
  return distanceKm(from, { latitude: shop.latitude, longitude: shop.longitude })
}

export function formatDistance(km: number) {
  const meters = Math.round(km * 100) * 10
  if (meters < 1000) return `${Math.max(meters, 10)} м`
  return `${km.toLocaleString('ru-RU', { maximumFractionDigits: km < 10 ? 1 : 0 })} км`
}

/** Nearest first; shops without coordinates go last, in their original order (∞ − ∞ is NaN, hence `|| 0`). */
export function sortByDistance(shops: CoffeeShopDto[], from: Point) {
  return shops
    .map((shop) => ({ shop, km: shopDistance(from, shop) }))
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || 0)
}

/** Reads «43.238949, 76.889709» as copied from 2GIS or Google Maps. Null when it is not a coordinate pair. */
export function parsePoint(text: string): Point | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text)
  if (!match) return null
  const point = { latitude: Number(match[1]), longitude: Number(match[2]) }
  return Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180 ? point : null
}
