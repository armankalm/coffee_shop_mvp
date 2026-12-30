import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { getCompanies, getManagedShops, type Company, type ManagedShop } from '../../api/manage'
import { useAuth } from '../../auth/AuthContext'
import { COMPANIES_MANAGE_PERMISSION, hasPermission } from '../../auth/permissions'
import { SkeletonRows } from '../../components'
import common from '../staff/StaffProducts.module.css'
import { BrandingPanel } from '../../branding/BrandingPanel'
import { CompaniesTab } from './CompaniesTab'
import { HistoryTab } from './HistoryTab'
import styles from './Manage.module.css'
import { ShopsTab } from './ShopsTab'
import { UsersTab } from './UsersTab'

type Tab = 'companies' | 'shops' | 'users' | 'branding' | 'history'

const TAB_TITLES: Record<Tab, string> = { companies: 'Сети', shops: 'Кофейни', users: 'Люди', branding: 'Брендинг', history: 'История' }

/** Super admins manage every network; network admins only the shops and the staff of their own. */
export function ManageScreen() {
  const { session } = useAuth()
  const isSuper = hasPermission(session?.role, COMPANIES_MANAGE_PERMISSION, session?.permissions)
  const tabs: Tab[] = isSuper ? ['companies', 'shops', 'users', 'branding', 'history'] : ['shops', 'users', 'branding', 'history']

  const [tab, setTab] = useState<Tab>(tabs[0]!)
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
          <button aria-pressed={tab === item} className={styles.tab} key={item} onClick={() => setTab(item)} type="button">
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
