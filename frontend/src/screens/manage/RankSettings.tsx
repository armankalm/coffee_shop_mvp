import { useEffect, useState, type FormEvent } from 'react'
import { getSettings, saveSettings, type Perk, type Program, type Settings } from '../../api/ranks'
import { Icon } from '../../components'
import { getProducts, type ProductDto } from '../../api/products'
import { formatMoney } from '../../format'
import common from '../staff/StaffProducts.module.css'
import styles from './RankSettings.module.css'

export function RankSettings({ shopId, expanded = false }: { shopId: number; expanded?: boolean }) {
  const [settings, setSettings] = useState<Settings>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    getSettings(shopId).then(data => {
      if (current) setSettings(data)
    }).catch(() => { if (current) setError(true) })
    return () => { current = false }
  }, [shopId, attempt])

  if (!settings) return error ? (
    <button type="button" className={common.secondaryButton} onClick={() => { setError(false); setAttempt(n => n + 1) }}>
      Не удалось загрузить привилегии. Повторить
    </button>
  ) : <p className={common.hint}>Загружаем привилегии…</p>

  const editor = <RankEditor settings={settings} shopId={shopId} />
  return expanded ? editor : (
    <details className={styles.embedded}>
      <summary>Привилегии за уровни</summary>
      {editor}
    </details>
  )
}

function Toggle({ title, hint, checked, onChange, name }: {
  title: string; hint: string; checked: boolean; onChange: (checked: boolean) => void; name: string
}) {
  return (
    <label className={styles.toggle}>
      <span><strong>{title}</strong><small>{hint}</small></span>
      <input type="checkbox" role="switch" aria-label={title} name={name} checked={checked}
        onChange={event => onChange(event.target.checked)} />
    </label>
  )
}

function RankEditor({ settings, shopId }: { settings: Settings; shopId: number }) {
  const [saved, setSaved] = useState(settings.program)
  const [menu, setMenu] = useState<ProductDto[] | null>()
  useEffect(() => {
    let current = true
    getProducts(shopId).then(items => { if (current) setMenu(items) })
      .catch(() => { if (current) setMenu(null) })
    return () => { current = false }
  }, [shopId])
  const [draft, setDraft] = useState(saved)
  const [days, setDays] = useState(String(saved.idleDays || 30))
  const [open, setOpen] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft) || (draft.idleDays > 0 && Number(days) !== saved.idleDays)
  const { tiers, reviews } = settings

  function update(changes: Partial<Program>) {
    setDraft({ ...draft, ...changes })
    setError('')
    setSuccess(false)
  }

  function changePerk(tier: number, perk?: Perk) {
    const perks = draft.perks.filter(p => p.tier !== tier)
    if (perk) perks.push(perk)
    update({ perks: perks.sort((a, b) => a.tier - b.tier) })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !dirty) return
    const incomplete = draft.perks.find(p => !p.title.trim())
    if (incomplete) {
      setOpen(incomplete.tier)
      setError('Укажите подарок для уровня «' + tiers[incomplete.tier - 1]?.name + '» или выберите «Без награды».')
      return
    }
    if (draft.enabled && !draft.perks.length) {
      setError('Выберите хотя бы один уровень и добавьте подарок или скидку.')
      return
    }
    const program = { ...draft, idleDays: draft.idleDays ? Number(days) : 0,
      perks: draft.perks.map(p => ({ ...p, title: p.title.trim() })) }
    setBusy(true)
    try {
      await saveSettings(shopId, program)
      setSaved(program)
      setDraft(program)
      setSuccess(true)
      setOpen(undefined)
    } catch {
      setError('Не удалось сохранить привилегии. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset disabled={busy} className={styles.fields}>
        <div className={styles.box}>
          <Toggle title="Привилегии в этой кофейне" name="enabled" checked={draft.enabled}
            hint={draft.enabled ? 'Включены. Гости могут получать награды.' : 'Выключены. Настройки наград сохраняются.'}
            onChange={enabled => update({ enabled })} />
        </div>

        <section aria-label="Награды по уровням">
          <div className={styles.heading}>
            <h2>Награды по уровням</h2>
            <span>{draft.perks.filter(p => p.title.trim()).length} из {tiers.slice(1).length}</span>
          </div>
          <div className={styles.box}>
            {tiers.slice(1).map(({ name, threshold }, i) => {
              const tier = i + 2
              const perk = draft.perks.find(p => p.tier === tier)
              const active = open === tier
              return (
                <div className={styles.level} key={tier}>
                  <button className={styles.row} type="button" aria-expanded={active}
                    onClick={() => setOpen(active ? undefined : tier)}>
                    <span className={styles.number}>{tier}</span>
                    <span className={styles.name}><strong>{name}</strong><small>{threshold.toLocaleString('ru-RU')} зёрен</small></span>
                    {perk ? (
                      <span className={styles.reward}>
                        <strong>{!perk.discountPercent && <Icon name="gift" size={16} />}
                          {perk.title.trim() || 'Укажите подарок'}</strong>
                        <small>{perk.monthly ? 'Каждый месяц' : 'Один раз'}</small>
                      </span>
                    ) : <span className={styles.add}><Icon name="plus" size={16} />Добавить</span>}
                    <Icon name="down" className={styles.arrow} size={18} />
                  </button>
                  {active && <BenefitEditor menu={menu} tier={tier} perk={perk} change={value => changePerk(tier, value)} />}
                </div>
              )
            })}
          </div>
        </section>

        <details className={styles.box}>
          <summary className={styles.rules}>
            <span><strong>Правила программы</strong>
              <small>{draft.includePast ? 'Все уровни' : 'Только новые уровни'} · {draft.idleDays
                ? 'Снижение каждые ' + (days || '…') + ' дн. без заказов' : 'Без снижения уровня'}</small>
            </span>
            <Icon name="down" className={styles.arrow} size={18} />
          </summary>
          <div className={styles.options}>
            <Toggle title="Учитывать прежние уровни" name="includePast" checked={draft.includePast}
              hint="Гости смогут получить награду за уровень, достигнутый до её запуска."
              onChange={includePast => update({ includePast })} />
            <Toggle title="Снижать уровень без заказов" name="decay" checked={draft.idleDays > 0}
              hint="Только в этой кофейне. Новый выданный заказ восстановит уровень. Зёрна сохранятся."
              onChange={on => update({ idleDays: on ? saved.idleDays || 30 : 0 })} />
            {draft.idleDays > 0 && <div className={styles.pair}>
              <label>Дней между снижениями
                <input className={common.input} name="idleDays" type="number" required min={1} max={3650}
                  value={days} onChange={e => { setDays(e.target.value); update({}) }} />
              </label>
              <label>На сколько уровней
                <select className={common.input} name="dropSteps" value={draft.dropSteps}
                  onChange={e => update({ dropSteps: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6].map(n => <option key={n}>{n}</option>)}
                </select>
              </label>
            </div>}
          </div>
        </details>

        {reviews.length > 0 && (
          <details className={styles.box}>
            <summary className={styles.rules}>Отзывы о последних заказах · {reviews.length}<Icon name="down" className={styles.arrow} /></summary>
            {reviews.map(r => <p className={styles.review} key={r.orderId}>№{r.orderId} · {r.stars} из 5 · {r.comment || 'Без комментария'}</p>)}
          </details>
        )}
      </fieldset>
      <div className={styles.footer}>
        {error ? <p className={common.error} role="alert">{error}</p> :
          <span role="status">{success ? 'Привилегии сохранены' : dirty ? 'Есть изменения' : ''}</span>}
        <div className={styles.actions}>
          {dirty && <button type="button" disabled={busy} onClick={() => {
            update(saved)
            setDays(String(saved.idleDays || 30))
            setOpen(undefined)
          }}>Отменить</button>}
          <button className={styles.save} disabled={busy || !dirty} type="submit">
            {busy ? 'Сохраняем…' : 'Сохранить привилегии'}
          </button>
        </div>
      </div>
    </form>
  )
}

function BenefitEditor({ tier, perk, change, menu }: {
  tier: number; perk: Perk | undefined; change: (perk?: Perk) => void; menu: ProductDto[] | null | undefined
}) {
  const kind = !perk ? 'none' : perk.discountPercent ? 'discount' : 'gift'
  function discount(percent: number) {
    change({ tier, monthly: perk?.monthly ?? false, title: 'Скидка ' + percent + '%', discountPercent: percent })
  }
  return (
    <div className={styles.editor}>
      <div className={styles.choices} role="group" aria-label="Вид награды">
        <button type="button" aria-pressed={kind === 'none'} onClick={() => change(undefined)}>Без награды</button>
        <button type="button" aria-pressed={kind === 'gift'}
          onClick={() => { if (kind !== 'gift') change({ tier, monthly: perk?.monthly ?? false, title: '', giftKind: 'PRODUCT' }) }}>Подарок</button>
        <button type="button" aria-pressed={kind === 'discount'}
          onClick={() => { if (kind !== 'discount') discount(5) }}>Скидка</button>
      </div>
      {perk && (
        <>
          <div className={styles.pair}>
            {perk.discountPercent ? (
              <label>Размер скидки
                <select className={common.input} name={'percent' + (tier - 2)} value={perk.discountPercent}
                  onChange={e => discount(Number(e.target.value))}>
                  {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}%</option>)}
                </select>
              </label>
            ) : (
              <GiftSelect menu={menu} perk={perk} change={change} />
            )}
            <label>Как часто выдавать
              <select className={common.input} value={perk.monthly ? 'monthly' : 'once'}
                onChange={e => change({ ...perk, monthly: e.target.value === 'monthly' })}>
                <option value="once">Один раз за уровень</option>
                <option value="monthly">Каждый месяц</option>
              </select>
            </label>
          </div>
          <small>{perk.discountPercent ? 'Скидка действует на один заказ после вычета бесплатного кофе.'
            : perk.giftKind === 'PRODUCT' ? 'Одна порция бесплатно. Добавки оплачиваются отдельно.'
            : perk.giftKind === 'ANY_TOPPING' ? 'Гость сам выбирает добавки к заказу. Если он выбрал одну, она будет бесплатной. Если несколько, система подарит самую дорогую из них.'
            : perk.giftKind === 'TOPPING' ? 'Стоимость одной добавки вычитается при выборе награды в корзине.'
            : 'Бариста выдаёт подарок вручную по QR. Цена заказа не меняется.'}
            {' '}{perk.monthly ? 'Пока гость на этом уровне, он может получать награду раз в месяц. Новый период начинается 1-го числа по времени Алматы.' : 'Награда сохранится при повышении уровня.'}</small>
        </>
      )}
    </div>
  )
}

function GiftSelect({ menu, perk, change }: {
  menu: ProductDto[] | null | undefined; perk: Perk; change: (perk: Perk) => void
}) {
  const products = (menu ?? []).filter(p => p.basePrice > 0)
  const toppings = Array.from(new Map((menu ?? []).flatMap(p => p.availableToppings)
    .filter(t => t.price > 0).map(t => [t.id, t])).values())
  const groups: { name: string; options: { key: string; id: number; name: string; price: number; available?: boolean }[] }[] = [
    { name: 'Добавки', options: toppings.map(t => ({ ...t, key: 'TOPPING:' + t.id })) },
    ...['Напитки', 'Еда', 'Другое'].map(name => ({
      name,
      options: products.filter(p => (p.category === 'FOOD' ? 'Еда' : p.category === 'OTHER' ? 'Другое' : 'Напитки') === name)
        .map(p => ({ ...p, price: p.basePrice, key: 'PRODUCT:' + p.id })),
    })),
  ]
  const value = !perk.giftKind ? 'manual' : perk.giftKind === 'ANY_TOPPING' ? 'any'
    : perk.giftId ? perk.giftKind + ':' + perk.giftId : ''
  function choose(key: string) {
    const base = { tier: perk.tier, monthly: perk.monthly }
    if (key === 'manual') return change({ ...base, title: '' })
    if (key === 'any') return change({ ...base, giftKind: 'ANY_TOPPING', title: 'Любая добавка' })
    const item = groups.flatMap(g => g.options).find(o => o.key === key)
    if (item) change({ ...base, giftKind: key.startsWith('PRODUCT:') ? 'PRODUCT' : 'TOPPING',
      giftId: item.id, title: item.name.slice(0, 160) })
  }
  return (
    <div className={styles.gift}>
      <label>Что подарить
        <select className={common.input} value={value} onChange={e => choose(e.target.value)}>
          <option value="" disabled>{menu === null ? 'Ошибка загрузки меню' : menu ? 'Выберите из меню' : 'Загрузка…'}</option>
          {perk.giftId && !groups.some(g => g.options.some(o => o.key === value)) &&
            <option disabled value={value}>{perk.title} · нет в меню</option>}
          {groups.map(g => g.options.length > 0 && <optgroup key={g.name} label={g.name}>
            {g.options.map(item => <option key={item.key} value={item.key}>
              {item.name} · {formatMoney(item.price)}{item.available === false ? ' · закончилось' : ''}
            </option>)}
          </optgroup>)}
          <option value="any">Любая добавка</option>
          <option value="manual">Другой подарок · вручную</option>
        </select>
      </label>
      {!perk.giftKind && <label>Название подарка
        <input name={'perk' + (perk.tier - 2)} className={common.input} placeholder="Например, фирменная кружка" maxLength={160}
          value={perk.title} onChange={e => change({ ...perk, title: e.target.value })} />
      </label>}
    </div>
  )
}
