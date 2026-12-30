import { useEffect, useState } from 'react'
import { guestPerks, type Perk } from '../../api/ranks'
import { DiscountPicker } from '../../bonus/DiscountPicker'
import type { ProductDto } from '../../api/products'
import { samePerk, type GiftLine } from '../../bonus/menuGift'
import styles from './PosOrderScreen.module.css'

type Props = {
  shopId: number
  code: string
  subtotal?: number
  choice?: Perk | undefined
  menu?: ProductDto[]
  lines?: GiftLine[]
  topping?: string
  onTopping?: (key: string) => void
  onChange?: (perk?: Perk) => void
}

export function GuestPerks({ shopId, code, subtotal = 0, choice, onChange, menu = [], lines = [], topping, onTopping }: Props) {
  const [perks, setPerks] = useState<Perk[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let current = true
    guestPerks(shopId, code).then(data => {
      if (current) setPerks(data)
    }).catch(() => { if (current) setMessage('Не удалось проверить подарки') })
    return () => { current = false }
  }, [shopId, code])

  async function redeem(perk: Perk) {
    if (!window.confirm('Подтвердить выдачу подарка «' + perk.title + '»? Цена заказа не изменится.')) return
    setBusy(true)
    try {
      const remaining = await guestPerks(shopId, code, perk)
      setPerks(remaining)
      if (choice && !remaining.some(p => samePerk(p, choice))) onChange?.(undefined)
      setMessage('Выдано · ' + perk.title)
    } catch {
      setMessage('Проверьте выдачу, повторно отсканировав карту')
      setPerks([])
      onChange?.(undefined)
    } finally {
      setBusy(false)
    }
  }
  if (!perks.some(p => !p.discountPercent || subtotal > 0) && !message) return null
  const toppings = menu.filter(p => lines.some(l => l.productId === p.id) || topping?.startsWith(p.id + ':')).flatMap(p =>
    p.availableToppings.filter(t => t.price > 0 && t.available !== false && perks.some(perk =>
      perk.giftKind === 'ANY_TOPPING' || (perk.giftKind === 'TOPPING' && perk.giftId === t.id)))
      .map(t => ({ key: p.id + ':' + t.id, label: p.name + ' · ' + t.name, price: t.price })))
  return (
    <section className={styles.guestSearch} aria-label="Подарки за уровень">
      {onTopping && toppings.length > 0 && (
        <label>Добавка к одной порции
          <select className={styles.input} value={topping} onChange={event => onTopping(event.target.value)}>
            <option value="">Без добавки</option>
            {toppings.map(t => <option key={t.key} value={t.key}>{t.label} · +{t.price} ₸</option>)}
          </select>
        </label>
      )}
      {onChange && <DiscountPicker subtotal={subtotal} perks={perks} choice={choice} onChange={onChange} lines={lines} menu={menu} />}
      {perks.filter(p => !p.discountPercent && !p.giftKind).map(perk => (
        <button key={perk.tier} type="button" className={styles.guestButton} disabled={busy} onClick={() => void redeem(perk)}>
          Выдать · {perk.title} (ур. {perk.tier})
        </button>
      ))}
      <span role="status">{message}</span>
    </section>
  )
}
