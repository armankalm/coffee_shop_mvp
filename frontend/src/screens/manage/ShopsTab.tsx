import { useEffect, useState, type FormEvent } from 'react'

import { createShop, updateShop, type Company, type ManagedShop, type ShopInput } from '../../api/manage'
import { getCities, type CityDto } from '../../api/shops'
import { getPosition, parsePoint } from '../../shop/geo'
import common from '../staff/StaffProducts.module.css'
import styles from './Manage.module.css'
import { useAction } from './useAction'
import { RankSettings } from './RankSettings'

const STATUSES = [
  { code: 'OPEN', title: 'Открыта' },
  { code: 'TEMPORARILY_CLOSED', title: 'Временно закрыта' },
  { code: 'CLOSED', title: 'Закрыта' },
]

type Props = {
  shops: ManagedShop[]
  companies: Company[]
  isSuper: boolean
  onChanged: () => Promise<unknown>
}

export function ShopsTab({ shops, companies, isSuper, onChanged }: Props) {
  const [cities, setCities] = useState<CityDto[]>([])
  const [openId, setOpenId] = useState<number | 'new' | null>(null)

  useEffect(() => {
    getCities()
      .then(setCities)
      .catch(() => undefined) // The city already set on a shop stays selectable.
  }, [])

  async function handleSaved() {
    await onChanged()
    setOpenId(null)
  }

  return (
    <>
      <div className={styles.toolbar}>
        <button
          className={common.primaryButton}
          onClick={() => setOpenId(openId === 'new' ? null : 'new')}
          type="button"
        >
          {openId === 'new' ? 'Отмена' : '+ Новая кофейня'}
        </button>
      </div>
      {openId === 'new' ? (
        <div className={styles.item}>
          <ShopForm cities={cities} companies={companies} isSuper={isSuper} onSaved={handleSaved} />
        </div>
      ) : null}
      {shops.length === 0 ? <p className={common.hint}>Кофеен пока нет.</p> : null}

      <ul className={common.list}>
        {shops.map((shop) => (
          <li className={styles.item} key={shop.id}>
            <button
              aria-expanded={openId === shop.id}
              className={styles.itemHead}
              onClick={() => setOpenId(openId === shop.id ? null : shop.id)}
              type="button"
            >
              <span className={styles.itemBody}>
                <span className={styles.itemTitle}>{shop.name}</span>
                <span className={styles.itemMeta}>
                  {shop.cityName}, {shop.address}
                  {isSuper && shop.companyName ? ` · ${shop.companyName}` : ''}
                </span>
              </span>
              {shop.companyId == null ? <span className={styles.blocked}>Без сети</span> : null}
              {shop.status !== 'OPEN' ? (
                <span className={common.badge}>{STATUSES.find((s) => s.code === shop.status)?.title ?? shop.status}</span>
              ) : null}
            </button>
            {openId === shop.id ? (
              <>
                <RankSettings shopId={shop.id} />
                <ShopForm cities={cities} companies={companies} isSuper={isSuper} onSaved={handleSaved} shop={shop} />
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  )
}

type FormProps = {
  shop?: ManagedShop
  cities: CityDto[]
  companies: Company[]
  isSuper: boolean
  onSaved: () => Promise<unknown>
}

function ShopForm({ shop, cities, companies, isSuper, onSaved }: FormProps) {
  const [name, setName] = useState(shop?.name ?? '')
  const [address, setAddress] = useState(shop?.address ?? '')
  const [cityId, setCityId] = useState(shop ? String(shop.cityId) : '')
  const [statusCode, setStatusCode] = useState(shop?.status ?? 'OPEN')
  const [companyId, setCompanyId] = useState(shop ? String(shop.companyId ?? '') : String(companies[0]?.id ?? ''))
  const [opensAt, setOpensAt] = useState(shop?.opensAt ?? '')
  const [closesAt, setClosesAt] = useState(shop?.closesAt ?? '')
  const [location, setLocation] = useState(
    shop?.latitude != null && shop.longitude != null ? `${shop.latitude}, ${shop.longitude}` : '',
  )
  const { busy, error, run } = useAction()

  async function fillMyLocation() {
    const { latitude, longitude } = await getPosition()
    setLocation(`${latitude.toFixed(6)}, ${longitude.toFixed(6)}`)
  }

  async function save() {
    const point = location.trim() ? parsePoint(location) : null
    if (location.trim() && !point) throw new Error('Координаты нужны в виде «43.238949, 76.889709»')
    const input: ShopInput = {
      name,
      address,
      cityId: Number(cityId),
      statusCode,
      companyId: companyId ? Number(companyId) : null,
      opensAt: opensAt || null,
      closesAt: closesAt || null,
      latitude: point?.latitude ?? null,
      longitude: point?.longitude ?? null,
    }
    await (shop ? updateShop(shop.id, input) : createShop(input))
    await onSaved()
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void run(save)
  }

  const knownCity = !shop || cities.some((city) => city.id === shop.cityId)

  return (
    <form className={styles.details} onSubmit={handleSubmit}>
      <div className={common.twoColumns}>
        <label className={common.field}>
          <span className={common.fieldLabel}>Название</span>
          <input className={common.input} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Адрес</span>
          <input className={common.input} onChange={(event) => setAddress(event.target.value)} required value={address} />
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Город</span>
          <select className={common.input} onChange={(event) => setCityId(event.target.value)} required value={cityId}>
            <option value="">Выберите город</option>
            {knownCity ? null : <option value={shop.cityId}>{shop.cityName}</option>}
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Статус</span>
          <select className={common.input} onChange={(event) => setStatusCode(event.target.value)} value={statusCode}>
            {STATUSES.map((status) => (
              <option key={status.code} value={status.code}>
                {status.title}
              </option>
            ))}
          </select>
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Открывается</span>
          <input
            className={common.input}
            onChange={(event) => setOpensAt(event.target.value)}
            required={closesAt !== ''}
            type="time"
            value={opensAt}
          />
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Закрывается</span>
          <input
            className={common.input}
            onChange={(event) => setClosesAt(event.target.value)}
            required={opensAt !== ''}
            type="time"
            value={closesAt}
          />
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Координаты (широта, долгота)</span>
          <input
            className={common.input}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="43.238949, 76.889709"
            value={location}
          />
        </label>
        {isSuper ? (
          <label className={common.field}>
            <span className={common.fieldLabel}>Сеть</span>
            <select className={common.input} onChange={(event) => setCompanyId(event.target.value)} value={companyId}>
              <option value="">Без сети (никто не видит)</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <p className={common.hint}>
        Часы действуют каждый день, время Алматы. Пустые поля — круглосуточно. Координаты нужны для поиска ближайшей
        кофейни: скопируйте их из карты или нажмите кнопку, находясь в кофейне.
      </p>
      {error ? <p className={common.error}>{error}</p> : null}
      <div className={common.confirm}>
        <button className={common.primaryButton} disabled={busy} type="submit">
          {busy ? 'Подождите…' : 'Сохранить'}
        </button>
        <button className={common.secondaryButton} disabled={busy} onClick={() => void run(fillMyLocation)} type="button">
          Я сейчас в кофейне
        </button>
      </div>
    </form>
  )
}
