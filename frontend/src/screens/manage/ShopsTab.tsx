import { useEffect, useState, type FormEvent } from 'react'

import { createShop, updateShop, type Company, type ManagedShop, type ShopInput } from '../../api/manage'
import { getCities, type CityDto } from '../../api/shops'
import common from '../staff/StaffProducts.module.css'
import styles from './Manage.module.css'
import { useAction } from './useAction'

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
              <ShopForm cities={cities} companies={companies} isSuper={isSuper} onSaved={handleSaved} shop={shop} />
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
  const { busy, error, run } = useAction()

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const input: ShopInput = {
      name,
      address,
      cityId: Number(cityId),
      statusCode,
      companyId: companyId ? Number(companyId) : null,
    }
    void run(() => (shop ? updateShop(shop.id, input) : createShop(input)).then(onSaved))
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
      {error ? <p className={common.error}>{error}</p> : null}
      <div>
        <button className={common.primaryButton} disabled={busy} type="submit">
          {busy ? 'Сохраняем…' : 'Сохранить'}
        </button>
      </div>
    </form>
  )
}
