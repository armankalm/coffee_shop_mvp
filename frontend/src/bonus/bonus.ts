type PricedLine = { unitPrice: number; quantity: number }

/** Match the server's HALF_UP rounding after subtracting free coffees. */
export function rankSavings(subtotal: number, perk?: { discountPercent?: number | null }) {
  return Math.round(Math.round(subtotal * 100) * (perk?.discountPercent ?? 0) / 100) / 100
}

export function countCoffees(coffees: PricedLine[]) {
  return coffees.reduce((sum, line) => sum + line.quantity, 0)
}

/** What `count` free coffees take off the total. The backend also makes the most expensive ones free. */
export function freeCoffeeDiscount(coffees: PricedLine[], count: number) {
  let left = count
  let discount = 0
  for (const line of [...coffees].sort((a, b) => b.unitPrice - a.unitPrice)) {
    const free = Math.min(left, line.quantity)
    discount += free * line.unitPrice
    left -= free
  }
  return discount
}

/** Label for an order line, null when nothing in it is free. */
export function freeLabel(quantity: number, freeQuantity = 0) {
  if (freeQuantity <= 0) return null
  return freeQuantity >= quantity ? 'Бесплатно по бонусам' : `${freeQuantity} из ${quantity} бесплатно по бонусам`
}
