import { useEffect, useState } from 'react'

import { getProductById } from '../api/products'
import type { Perk } from '../api/ranks'
import { Icon } from '../components'
import { ProductPhoto } from '../components/ProductPhoto'
import { ingredientPhoto } from '../menu/ingredientPhoto'
import styles from './Rank.module.css'

/** Picture of a reward: the product or topping itself, the percentage, or a gift box. */
export function RewardPhoto({ perk }: { perk: Perk }) {
  const productId = perk.giftKind === 'PRODUCT' ? perk.giftId : null
  const [photo, setPhoto] = useState<{ id: number; path: string | null }>()

  useEffect(() => {
    if (!productId) return
    let current = true
    getProductById(productId)
      .then((product) => { if (current) setPhoto({ id: productId, path: product.imagePath }) })
      .catch(() => { if (current) setPhoto({ id: productId, path: null }) })
    return () => { current = false }
  }, [productId])

  if (perk.discountPercent) return <span className={styles.photo} aria-hidden="true">−{perk.discountPercent}%</span>
  if (productId) {
    // Empty tile until the product answers, so the fallback picture does not flash first.
    if (photo?.id !== productId) return <span className={styles.photo} />
    return <ProductPhoto className={styles.photo} imagePath={photo.path} name={perk.title} width={76} />
  }
  const topping = perk.giftKind === 'TOPPING' ? ingredientPhoto(perk.title) : null
  return <span className={styles.photo}>{topping ? <img src={topping} alt="" /> : <Icon name="gift" size={26} />}</span>
}
