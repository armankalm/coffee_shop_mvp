import type { Perk } from '../api/ranks'
import type { ProductDto } from '../api/products'
import { formatMoney } from '../format'
import { rewardValue, type GiftLine } from './menuGift'
import styles from './Rank.module.css'

type Props = {
  perks: Perk[]
  subtotal: number
  choice: Perk | undefined
  onChange: (perk?: Perk) => void
  lines: GiftLine[]
  menu: ProductDto[]
}

export function DiscountPicker({ perks, subtotal, choice, onChange, lines, menu }: Props) {
  const options = perks.filter(p => p.discountPercent || p.giftKind)
    .map(perk => ({ perk, ...rewardValue(perk, subtotal, lines, menu) }))
    .filter(o => o.savings > 0 || o.perk.giftKind)
  if (!options.length) return null
  const selected = options.find(o => o.perk.tier === choice?.tier && o.savings > 0)
  return (
    <div className={styles.discount}>
      <label>Награда за уровень
        <select value={selected?.perk.tier ?? ''} onChange={event => onChange(options.find(o => o.perk.tier === Number(event.target.value))?.perk)}>
          <option value="">Сохранить на потом</option>
          {options.map(({ perk, savings, label }) => (
            <option key={perk.tier} value={perk.tier} disabled={!savings}>
              {label} · {savings ? '−' + formatMoney(savings) : 'нет в заказе'} · ур. {perk.tier} {perk.monthly ? 'за месяц' : 'разово'}
            </option>
          ))}
        </select>
      </label>
      {selected?.perk.giftKind && <span>В подарок × 1 · {selected.label} · −{formatMoney(selected.savings)}</span>}
      {options.some(o => !o.savings) && <small>Добавьте нужный товар или добавку к платной позиции. Если их нет в наличии, подарок сохранится.</small>}
    </div>
  )
}
