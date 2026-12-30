import type { Perk } from '../api/ranks'
import type { ProductDto } from '../api/products'
import { rankSavings } from './bonus'

export type GiftLine = {
  productId: number
  basePrice: number
  toppingIds: number[]
  toppingsPrice: number
  quantity: number
}

export function samePerk(a: Perk, b: Perk) {
  return a.tier === b.tier && a.monthly === b.monthly && a.discountPercent === b.discountPercent
    && a.giftKind === b.giftKind && a.giftId === b.giftId && a.title === b.title
}

// Bonus coffees are assigned to the most expensive cups before applying a level reward.
export function paidLines(lines: GiftLine[], coffeeIds: Set<number> | undefined, free: number) {
  const price = (line: GiftLine) => Math.round((line.basePrice + line.toppingsPrice) * 100)
  return [...lines].sort((a, b) => price(b) - price(a)).filter(line => {
    if (!coffeeIds?.has(line.productId)) return true
    const used = Math.min(free, line.quantity)
    free -= used
    return used < line.quantity
  })
}

export function rewardValue(perk: Perk, subtotal: number, lines: GiftLine[], menu: ProductDto[]) {
  if (!perk.giftKind) return { savings: rankSavings(subtotal, perk), label: perk.title }
  let savings = 0
  let label = perk.title
  for (const line of lines) {
    const product = menu.find(p => p.id === line.productId && p.available)
    if (!product) continue
    if (perk.giftKind === 'PRODUCT') {
      if (product.id === perk.giftId) return { savings: line.basePrice, label: product.name }
    } else {
      for (const t of product.availableToppings) {
        if (t.available !== false && line.toppingIds.includes(t.id) && t.price > savings &&
          (perk.giftKind === 'ANY_TOPPING' || t.id === perk.giftId)) {
          savings = t.price
          label = t.name
        }
      }
    }
  }
  return { savings, label }
}
