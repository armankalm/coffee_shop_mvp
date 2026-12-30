import { useCallback, useEffect, useState } from 'react'

import { getProductById, getProducts } from '../api/products'

type Unavailable = { shopId: number; reasons: Map<number, string> }

const NONE = new Map<number, string>()

/** Whatever the shop's menu does not offer right now is explained one by one. */
async function findUnavailable(shopId: number, productIds: number[]): Promise<Map<number, string>> {
  const menu = new Set((await getProducts(shopId)).filter((product) => product.available).map((product) => product.id))
  const missing = productIds.filter((id) => !menu.has(id))
  const reasons = await Promise.all(
    missing.map(async (id): Promise<[number, string]> => {
      const product = await getProductById(id).catch(() => null)
      return [id, product?.shopId != null && product.shopId !== shopId ? 'Из другой кофейни' : 'Закончилось']
    }),
  )
  return new Map(reasons)
}

/**
 * Cart products that cannot be ordered right now: id to the reason shown to the guest. Checked again when
 * the guest returns to the page and on `recheck`. While unknown (offline) nothing is marked: the server decides.
 */
export function useUnavailableProducts(shopId: number | undefined, productIds: number[]) {
  const [state, setState] = useState<Unavailable | null>(null)
  const [version, setVersion] = useState(0)
  const key = [...new Set(productIds)].sort((a, b) => a - b).join(',')
  const recheck = useCallback(() => setVersion((value) => value + 1), [])

  useEffect(() => {
    if (shopId == null || !key) return
    let cancelled = false
    findUnavailable(shopId, key.split(',').map(Number))
      .then((reasons) => {
        if (!cancelled) setState({ shopId, reasons })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [shopId, key, version])

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') recheck()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [recheck])

  return { unavailable: state && state.shopId === shopId ? state.reasons : NONE, recheck }
}
