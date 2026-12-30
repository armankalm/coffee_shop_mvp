import { useNavigate } from 'react-router-dom'

import type { Perk } from '../api/ranks'
import { useCart } from '../cart/CartContext'
import { useShop } from '../shop/ShopContext'
import { useToast } from '../toast/ToastContext'

const key = (shopId: number) => `coffee.reward.${shopId}`

/** Level whose reward the guest picked for the next order in this shop. Kept until it is ordered or unpicked. */
export function pickedReward(shopId: number) {
  return Number(sessionStorage.getItem(key(shopId))) || null
}

export function savePickedReward(shopId: number, tier?: number) {
  if (tier) sessionStorage.setItem(key(shopId), String(tier))
  else sessionStorage.removeItem(key(shopId))
}

/** Rewards typed in by hand are not in the menu: only the barista can give them. */
export function canOrder(perk: Perk) {
  return Boolean(perk.discountPercent || perk.giftKind)
}

/** Remembers the reward for the cart and opens the place where the order continues. */
export function usePickReward() {
  const navigate = useNavigate()
  const { shop } = useShop()
  const { lines } = useCart()
  const { showToast } = useToast()

  return (perk: Perk) => {
    if (!shop) return
    savePickedReward(shop.id, perk.tier)
    if (perk.giftKind === 'PRODUCT' && perk.giftId) {
      navigate(`/product/${perk.giftId}`)
    } else if (perk.discountPercent && lines.some((line) => line.shopId === shop.id)) {
      navigate('/cart')
    } else {
      navigate('/catalog')
      showToast({ message: `${perk.title}: выберите напиток, награда применится в корзине` })
    }
  }
}
