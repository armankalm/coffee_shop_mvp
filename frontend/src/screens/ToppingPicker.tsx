import { useRef, useState } from 'react'
import { Icon } from '../components'
import { formatMoney } from '../format'
import type { ToppingGroup } from '../menu/toppingGroups'
import { ingredientPhoto } from '../menu/ingredientPhoto'
import styles from './Cream.module.css'

type Props = {
  groups: ToppingGroup[]
  selected: number[]
  giftIds?: number[]
  onToggle: (id: number) => void
  onClear: () => void
  hint: string | null
}

const labels: Record<string, string> = {
  MILK: 'Молоко', SYRUP: 'Сиропы', TOPPING: 'Топинги', EXTRAS: 'Ещё',
}

export function ToppingPicker({ groups, selected, giftIds, onToggle, onClear, hint }: Props) {
  const picker = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const group = groups[active] ?? groups[0]
  if (!group) return null
  const chosen = groups.flatMap(g => g.toppings).filter(t => selected.includes(t.id))

  return (
    <div className={styles.picker} ref={picker}>
      <div className={styles.flavors} role="group" aria-label="Виды добавок">
        {groups.map((entry, index) => {
          const count = entry.toppings.filter(t => selected.includes(t.id)).length
          return (
            <button
              key={entry.title}
              type="button"
              aria-pressed={group === entry}
              onClick={() => {
                if (picker.current && picker.current.getBoundingClientRect().top < 0) {
                  picker.current.scrollIntoView({ block: 'start' })
                }
                setActive(index)
              }}
            >
              {labels[entry.toppings[0]!.type] ?? entry.title}
              {count > 0 && <sup>{count}</sup>}
            </button>
          )
        })}
      </div>
      <div className={styles.pickerNote}>
        <span>{group.exclusive ? 'Выберите один вариант' : 'Можно выбрать несколько'}</span>
        {chosen.length > 0 && <button type="button" onClick={onClear}>Сбросить всё</button>}
      </div>
      <div className={styles.chips} key={group.title} role="group" aria-label={group.title}>
        {group.toppings.map(topping => {
          const checked = selected.includes(topping.id)
          const stopped = topping.available === false
          const photo = ingredientPhoto(topping.name)
          return (
            <button
              className={styles.chip}
              key={topping.id}
              aria-pressed={checked}
              disabled={stopped}
              onClick={() => onToggle(topping.id)}
              type="button"
            >
              {photo ? <img src={photo} alt="" /> : <Icon name="cup" size={36} />}
              <span>{topping.name}</span>
              <small>{stopped ? 'Закончилось' : topping.price ? '+' + formatMoney(topping.price) : 'Бесплатно'}</small>
              {giftIds?.includes(topping.id) && <small>Есть подарок</small>}
              {stopped ? null : <i key={String(checked)}><Icon name={checked ? 'check' : 'plus'} size={15} /></i>}
            </button>
          )
        })}
      </div>
      {hint && <p className={styles.hint} role="status">{hint}</p>}
      {chosen.length > 0 && (
        <div className={styles.chosen} role="group" aria-label="Выбранные добавки">
          {chosen.map(t => (
            <button type="button" key={t.id} aria-label={'Убрать ' + t.name} onClick={() => onToggle(t.id)}>
              {t.name} <Icon name="close" size={14} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
