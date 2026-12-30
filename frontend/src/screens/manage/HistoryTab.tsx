import { useEffect, useState } from 'react'

import { getAdminActions, type AdminActionPage, type Company } from '../../api/manage'
import { SkeletonRows } from '../../components'
import common from '../staff/StaffProducts.module.css'
import styles from './Manage.module.css'
import { ROLE_TITLES } from './roles'

const TIME = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

/** Who changed what. Super admins see every network, network admins only their own. */
export function HistoryTab({ companies, isSuper }: { companies: Company[]; isSuper: boolean }) {
  const [filter, setFilter] = useState({ companyId: null as number | null, page: 0 })
  const [result, setResult] = useState<AdminActionPage | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getAdminActions(filter.companyId, filter.page)
      .then((page) => {
        if (cancelled) return
        setResult(page)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Не удалось загрузить историю')
      })
    return () => {
      cancelled = true
    }
  }, [filter])

  return (
    <>
      {isSuper ? (
        <div className={styles.filters}>
          <select
            aria-label="Сеть"
            className={common.input}
            onChange={(event) => setFilter({ companyId: event.target.value ? Number(event.target.value) : null, page: 0 })}
            value={filter.companyId ?? ''}
          >
            <option value="">Все сети</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {error ? (
        <p className={common.error} role="alert">
          {error}
        </p>
      ) : null}
      {!result && !error ? <SkeletonRows label="Загружаем историю…" count={6} /> : null}
      {result && result.items.length === 0 ? <p className={common.hint}>Действий пока нет.</p> : null}

      <ul className={common.list}>
        {result?.items.map((entry) => {
          const company = isSuper ? companies.find((item) => item.id === entry.companyId)?.name : undefined
          return (
            <li className={`${styles.item} ${styles.historyItem}`} key={entry.id}>
              <span className={styles.itemTitle}>
                {entry.action}
                {entry.target ? `: ${entry.target}` : ''}
              </span>
              {entry.details ? <span className={styles.changes}>{entry.details}</span> : null}
              <span className={styles.itemMeta}>
                <time dateTime={entry.createdAt}>{TIME.format(new Date(entry.createdAt))}</time>
                {` · ${entry.actorName ? `${entry.actorName}, ` : ''}${entry.actorEmail} · ${ROLE_TITLES[entry.actorRole] ?? entry.actorRole}`}
                {company ? ` · ${company}` : ''}
              </span>
            </li>
          )
        })}
      </ul>

      {result && result.pageCount > 1 ? (
        <div className={styles.pager}>
          <button
            className={common.secondaryButton}
            disabled={result.page === 0}
            onClick={() => setFilter({ ...filter, page: result.page - 1 })}
            type="button"
          >
            Назад
          </button>
          <span className={common.hint}>
            {result.page + 1} из {result.pageCount}
          </span>
          <button
            className={common.secondaryButton}
            disabled={result.page + 1 >= result.pageCount}
            onClick={() => setFilter({ ...filter, page: result.page + 1 })}
            type="button"
          >
            Дальше
          </button>
        </div>
      ) : null}
    </>
  )
}
