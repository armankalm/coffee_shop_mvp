import { useState, type FormEvent } from 'react'

import { blockCompany, createCompany, renameCompany, unblockCompany, type Company } from '../../api/manage'
import common from '../staff/StaffProducts.module.css'
import styles from './Manage.module.css'
import { useAction } from './useAction'

type Props = { companies: Company[]; onChanged: () => Promise<unknown> }

export function CompaniesTab({ companies, onChanged }: Props) {
  const [name, setName] = useState('')
  const { busy, error, run } = useAction()

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (await run(() => createCompany(name).then(onChanged))) setName('')
  }

  return (
    <>
      <form className={styles.inlineForm} onSubmit={handleCreate}>
        <input
          aria-label="Название новой сети"
          className={common.input}
          onChange={(event) => setName(event.target.value)}
          placeholder="Название новой сети"
          required
          value={name}
        />
        <button className={common.primaryButton} disabled={busy} type="submit">
          Добавить сеть
        </button>
      </form>
      {error ? <p className={common.error}>{error}</p> : null}
      {companies.length === 0 ? <p className={common.hint}>Сетей пока нет.</p> : null}
      <ul className={common.list}>
        {companies.map((company) => (
          <CompanyRow company={company} key={company.id} onChanged={onChanged} />
        ))}
      </ul>
    </>
  )
}

function CompanyRow({ company, onChanged }: { company: Company; onChanged: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(company.name)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useAction()

  return (
    <li className={styles.item}>
      <button aria-expanded={open} className={styles.itemHead} onClick={() => setOpen(!open)} type="button">
        <span className={styles.itemBody}>
          <span className={styles.itemTitle}>{company.name}</span>
          <span className={styles.itemMeta}>
            Кофеен: {company.shopCount} · сотрудников: {company.staffCount}
          </span>
        </span>
        {company.blocked ? <span className={styles.blocked}>Заблокирована</span> : null}
      </button>

      {open ? (
        <div className={styles.details}>
          <form
            className={styles.inlineForm}
            onSubmit={(event) => {
              event.preventDefault()
              void run(() => renameCompany(company.id, name).then(onChanged))
            }}
          >
            <input
              aria-label="Название сети"
              className={common.input}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
            <button className={common.secondaryButton} disabled={busy || name.trim() === company.name} type="submit">
              Переименовать
            </button>
          </form>

          {company.blocked ? (
            <>
              <p className={common.hint}>
                Кофейни скрыты от клиентов, сотрудники не могут войти.
                {company.blockedReason ? ` Причина: ${company.blockedReason}` : ''}
              </p>
              <button
                className={common.secondaryButton}
                disabled={busy}
                onClick={() => void run(() => unblockCompany(company.id).then(onChanged))}
                type="button"
              >
                Разблокировать сеть
              </button>
            </>
          ) : (
            <form
              className={styles.inlineForm}
              onSubmit={(event) => {
                event.preventDefault()
                void run(() => blockCompany(company.id, reason).then(onChanged))
              }}
            >
              <input
                aria-label="Причина блокировки"
                className={common.input}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Причина блокировки (необязательно)"
                value={reason}
              />
              <button className={common.dangerOutline} disabled={busy} type="submit">
                Заблокировать сеть
              </button>
            </form>
          )}
          {error ? <p className={common.error}>{error}</p> : null}
        </div>
      ) : null}
    </li>
  )
}
