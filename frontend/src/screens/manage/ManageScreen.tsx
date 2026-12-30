import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { getCompanies, getManagedShops, type Company, type ManagedShop } from '../../api/manage'
import { useAuth } from '../../auth/AuthContext'
import { COMPANIES_MANAGE_PERMISSION, hasPermission } from '../../auth/permissions'
import { SkeletonRows } from '../../components'
import common from '../staff/StaffProducts.module.css'
import { BrandingPanel } from '../../branding/BrandingPanel'
import { CompaniesTab } from './CompaniesTab'
import { HistoryTab } from './HistoryTab'
import { RankSettings } from './RankSettings'
import styles from './Manage.module.css'
import { ShopsTab } from './ShopsTab'
import { UsersTab } from './UsersTab'

type Tab = 'companies' | 'shops' | 'ranks' | 'users' | 'branding' | 'history'

const TAB_TITLES: Record<Tab, string> = {
  companies: 'Сети', shops: 'Кофейни', ranks: 'Рейтинг и привилегии',
  users: 'Люди', branding: 'Брендинг', history: 'История',
}

/** Super admins manage every network; network admins only the shops and the staff of their own. */
export function ManageScreen() {
  const { session } = useAuth()
  const isSuper = hasPermission(session?.role, COMPANIES_MANAGE_PERMISSION, session?.permissions)
  const tabs = (Object.keys(TAB_TITLES) as Tab[]).filter(item => isSuper || item !== 'companies')

  const [params, setParams] = useSearchParams()
  const tab = tabs.find(item => item === params.get('tab')) ?? tabs[0]!
  const [data, setData] = useState<{ companies: Company[]; shops: ManagedShop[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(
    () =>
      Promise.all([getCompanies(), getManagedShops()])
        .then(([companies, shops]) => {
          setData({ companies, shops })
          setError(null)
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Не удалось загрузить данные')),
    [],
  )

  useEffect(() => {
    void reload()
  }, [reload])

  const title = isSuper ? 'Супер-админка' : (data?.companies[0]?.name ?? 'Моя сеть')
  const shop = data?.shops.find(item => item.id === Number(params.get('shop'))) ?? data?.shops[0]

  return (
    <main className={`${common.screen} ${styles.wide}`}>
      <header className={common.header}>
        <div className={common.headerTitle}>
          <Link className={common.back} to="/staff">
            ← Назад
          </Link>
          <h1 className={common.title}>{title}</h1>
        </div>
      </header>

      <div className={styles.tabs} role="group" aria-label="Разделы">
        {tabs.map((item) => (
          <button aria-pressed={tab === item} className={styles.tab} key={item}
            onClick={() => setParams({ tab: item, ...(shop ? { shop: String(shop.id) } : {}) }, { replace: true })} type="button">
            {isSuper || item !== 'users' ? TAB_TITLES[item] : 'Сотрудники'}
          </button>
        ))}
      </div>

      {error ? (
        <p className={common.error} role="alert">
          {error}
        </p>
      ) : null}
      {!data && !error ? <SkeletonRows label="Загружаем…" count={5} /> : null}

      {data && tab === 'companies' ? <CompaniesTab companies={data.companies} onChanged={reload} /> : null}
      {data && tab === 'shops' ? (
        <ShopsTab companies={data.companies} isSuper={isSuper} onChanged={reload} shops={data.shops} />
      ) : null}
      {data && tab === 'ranks' && (shop ? (
        <section className={styles.section} aria-label="Рейтинг и привилегии">
          <label className={common.field}>
            <span className={common.fieldLabel}>Кофейня</span>
            <select className={common.input} value={shop.id} aria-label="Кофейня для настройки привилегий"
              onChange={event => setParams({ tab, shop: event.target.value }, { replace: true })}>
              {data.shops.map(item => (
                <option key={item.id} value={item.id}>
                  {isSuper && item.companyName ? item.companyName + ' · ' : ''}{item.name} — {item.cityName}, {item.address}
                </option>
              ))}
            </select>
          </label>
          <RankSettings key={shop.id} shopId={shop.id} expanded />
        </section>
      ) : <p className={common.hint}>Добавьте кофейню в разделе «Кофейни», чтобы настроить привилегии.</p>)}
      {data && tab === 'branding' && <BrandingPanel companies={data.companies} isSuper={isSuper} />}
      {data && tab === 'history' ? <HistoryTab companies={data.companies} isSuper={isSuper} /> : null}
      {data && tab === 'users' ? (
        <UsersTab
          companies={data.companies}
          isSuper={isSuper}
          onChanged={reload}
          ownEmail={session?.email ?? ''}
          shops={data.shops}
        />
      ) : null}
    </main>
  )
}
