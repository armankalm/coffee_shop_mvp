import type { CoffeeShopDto } from '../api/shops'

/** `openNow` comes from the server clock; it is missing for a shop stored before working hours existed. */
export function isShopOpen(shop: CoffeeShopDto) {
  return shop.openNow ?? (shop.status === 'OPEN' || shop.status === 'ACTIVE')
}

/** «Открыто до 22:00», «Закрыто до 08:00», or the plain status when the shop has no hours. */
export function shopStatusLabel(shop: CoffeeShopDto) {
  if (shop.status !== 'OPEN' || shop.openNow == null || !shop.opensAt || !shop.closesAt) return shop.statusNameRu
  return shop.openNow ? `Открыто до ${shop.closesAt}` : `Закрыто до ${shop.opensAt}`
}
