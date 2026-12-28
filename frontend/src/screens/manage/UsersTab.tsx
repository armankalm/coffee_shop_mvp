import { useCallback, useEffect, useState, type FormEvent } from 'react'

import {
  blockUser,
  createUser,
  getManagedUsers,
  setUserPassword,
  unblockUser,
  updateAccess,
  type AccessInput,
  type Company,
  type ManagedShop,
  type ManagedUser,
  type UserPage,
} from '../../api/manage'
import { SkeletonRows } from '../../components'
import common from '../staff/StaffProducts.module.css'
import styles from './Manage.module.css'
import { useAction } from './useAction'

const ROLE_TITLES: Record<string, string> = {
  USER: 'Клиент',
  BARISTA: 'Бариста',
  MANAGER: 'Менеджер',
  ADMIN: 'Админ сети',
  SUPER_ADMIN: 'Супер-админ',
}
const STAFF_ROLES = ['BARISTA', 'MANAGER', 'ADMIN']
const SEARCH_DELAY_MS = 300

type Props = {
  companies: Company[]
  shops: ManagedShop[]
  isSuper: boolean
  ownEmail: string
  onChanged: () => Promise<unknown>
}

export function UsersTab({ companies, shops, isSuper, ownEmail, onChanged }: Props) {
  const [filter, setFilter] = useState({ query: '', role: '', companyId: null as number | null, page: 0 })
  const [result, setResult] = useState<UserPage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<number | 'new' | null>(null)

  const load = useCallback(
    () =>
      getManagedUsers(filter).then((page) => {
        setError(null)
        return page
      }),
    [filter],
  )

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      load()
        .then((page) => {
          if (!cancelled) setResult(page)
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Не удалось загрузить список')
        })
    }, SEARCH_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [load])

  async function handleChanged() {
    setResult(await load())
    await onChanged()
  }

  return (
    <>
      <div className={styles.filters}>
        <input
          aria-label="Поиск"
          className={common.input}
          onChange={(event) => setFilter({ ...filter, query: event.target.value, page: 0 })}
          placeholder="Имя, почта или телефон"
          type="search"
          value={filter.query}
        />
        <select
          aria-label="Роль"
          className={common.input}
          onChange={(event) => setFilter({ ...filter, role: event.target.value, page: 0 })}
          value={filter.role}
        >
          <option value="">Все роли</option>
          {(isSuper ? Object.keys(ROLE_TITLES) : STAFF_ROLES).map((role) => (
            <option key={role} value={role}>
              {ROLE_TITLES[role]}
            </option>
          ))}
        </select>
        {isSuper ? (
          <select
            aria-label="Сеть"
            className={common.input}
            onChange={(event) =>
              setFilter({ ...filter, companyId: event.target.value ? Number(event.target.value) : null, page: 0 })
            }
            value={filter.companyId ?? ''}
          >
            <option value="">Все сети</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        ) : null}
        <button
          className={common.primaryButton}
          onClick={() => setOpenId(openId === 'new' ? null : 'new')}
          type="button"
        >
          {openId === 'new' ? 'Отмена' : '+ Добавить'}
        </button>
      </div>

      {openId === 'new' ? (
        <div className={styles.item}>
          <NewUserForm
            companies={companies}
            isSuper={isSuper}
            onSaved={async () => {
              await handleChanged()
              setOpenId(null)
            }}
            shops={shops}
          />
        </div>
      ) : null}

      {error ? (
        <p className={common.error} role="alert">
          {error}
        </p>
      ) : null}
      {!result && !error ? <SkeletonRows label="Загружаем людей…" count={6} /> : null}
      {result && result.items.length === 0 ? <p className={common.hint}>Никого не нашлось.</p> : null}

      <ul className={common.list}>
        {result?.items.map((user) => (
          <li className={styles.item} key={user.id}>
            <button
              aria-expanded={openId === user.id}
              className={styles.itemHead}
              onClick={() => setOpenId(openId === user.id ? null : user.id)}
              type="button"
            >
              <span className={styles.itemBody}>
                <span className={styles.itemTitle}>{user.name ?? user.email}</span>
                <span className={styles.itemMeta}>
                  {user.name ? `${user.email} · ` : ''}
                  {ROLE_TITLES[user.role] ?? user.role}
                  {isSuper && user.companyName ? ` · ${user.companyName}` : ''}
                </span>
              </span>
              {user.blocked ? <span className={styles.blocked}>Заблокирован</span> : null}
            </button>
            {openId === user.id ? (
              user.email === ownEmail ? (
                <p className={`${common.hint} ${styles.details}`}>
                  Это вы. Свой доступ изменить нельзя, пароль меняется в профиле.
                </p>
              ) : (
                <UserDetails
                  companies={companies}
                  isSuper={isSuper}
                  onChanged={handleChanged}
                  shops={shops}
                  user={user}
                />
              )
            ) : null}
          </li>
        ))}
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

type AccessFieldsProps = {
  value: AccessInput
  onChange: (value: AccessInput) => void
  companies: Company[]
  shops: ManagedShop[]
  isSuper: boolean
  /** Offer "customer", i.e. dismissal; pointless when adding a new person. */
  canDismiss: boolean
}

function AccessFields({ value, onChange, companies, shops, isSuper, canDismiss }: AccessFieldsProps) {
  const isStaff = STAFF_ROLES.includes(value.role)
  const roles = [...(canDismiss ? ['USER'] : []), ...STAFF_ROLES, ...(isSuper ? ['SUPER_ADMIN'] : [])]
  const networkShops = isSuper ? shops.filter((shop) => shop.companyId === value.companyId) : shops

  return (
    <>
      <div className={common.twoColumns}>
        <label className={common.field}>
          <span className={common.fieldLabel}>Роль</span>
          <select
            className={common.input}
            onChange={(event) => onChange({ ...value, role: event.target.value })}
            value={value.role}
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {role === 'USER' && !isSuper ? 'Уволен (обычный клиент)' : ROLE_TITLES[role]}
              </option>
            ))}
          </select>
        </label>
        {isSuper && isStaff ? (
          <label className={common.field}>
            <span className={common.fieldLabel}>Сеть</span>
            <select
              className={common.input}
              onChange={(event) =>
                onChange({
                  ...value,
                  companyId: event.target.value ? Number(event.target.value) : null,
                  shopIds: [],
                })
              }
              required
              value={value.companyId ?? ''}
            >
              <option value="">Выберите сеть</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {isStaff ? (
        <fieldset className={common.fieldset}>
          <legend className={common.fieldLabel}>Где работает</legend>
          <label className={common.checkRow}>
            <input
              checked={value.allShops}
              onChange={(event) => onChange({ ...value, allShops: event.target.checked })}
              type="checkbox"
            />
            <span>Все кофейни сети, включая новые</span>
          </label>
          {value.allShops
            ? null
            : networkShops.map((shop) => (
                <label className={common.checkRow} key={shop.id}>
                  <input
                    checked={value.shopIds.includes(shop.id)}
                    onChange={(event) =>
                      onChange({
                        ...value,
                        shopIds: event.target.checked
                          ? [...value.shopIds, shop.id]
                          : value.shopIds.filter((id) => id !== shop.id),
                      })
                    }
                    type="checkbox"
                  />
                  <span>
                    {shop.name}
                    <span className={common.checkHint}>{shop.address}</span>
                  </span>
                </label>
              ))}
          {!value.allShops && value.shopIds.length === 0 ? (
            <p className={common.hint}>Ни одна кофейня не выбрана: сотрудник ничего не увидит.</p>
          ) : null}
        </fieldset>
      ) : null}
    </>
  )
}

type NewUserFormProps = Pick<Props, 'companies' | 'shops' | 'isSuper'> & { onSaved: () => Promise<unknown> }

function NewUserForm({ companies, shops, isSuper, onSaved }: NewUserFormProps) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [access, setAccess] = useState<AccessInput>({
    role: 'BARISTA',
    companyId: companies[0]?.id ?? null,
    allShops: true,
    shopIds: [],
  })
  const { busy, error, run } = useAction()

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void run(() => createUser({ email, name, access }).then(onSaved))
  }

  return (
    <form className={styles.details} onSubmit={handleSubmit}>
      <p className={common.hint}>Человек войдёт по этой почте: через Google или по коду из письма.</p>
      <div className={common.twoColumns}>
        <label className={common.field}>
          <span className={common.fieldLabel}>Email</span>
          <input
            className={common.input}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <label className={common.field}>
          <span className={common.fieldLabel}>Имя</span>
          <input className={common.input} onChange={(event) => setName(event.target.value)} value={name} />
        </label>
      </div>
      <AccessFields
        canDismiss={false}
        companies={companies}
        isSuper={isSuper}
        onChange={setAccess}
        shops={shops}
        value={access}
      />
      {error ? <p className={common.error}>{error}</p> : null}
      <div>
        <button className={common.primaryButton} disabled={busy} type="submit">
          {busy ? 'Добавляем…' : 'Добавить'}
        </button>
      </div>
    </form>
  )
}

type UserDetailsProps = Pick<Props, 'companies' | 'shops' | 'isSuper'> & {
  user: ManagedUser
  onChanged: () => Promise<unknown>
}

function UserDetails({ user, companies, shops, isSuper, onChanged }: UserDetailsProps) {
  const [access, setAccess] = useState<AccessInput>({
    role: user.role,
    companyId: user.companyId ?? companies[0]?.id ?? null,
    allShops: user.role === 'USER' ? true : user.allShops,
    shopIds: user.shopIds,
  })
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const { busy, error, run } = useAction()

  async function submit(action: () => Promise<unknown>, done: string) {
    setNotice(null)
    if (await run(() => action().then(onChanged))) setNotice(done)
  }

  return (
    <div className={styles.details}>
      <form
        className={styles.section}
        onSubmit={(event) => {
          event.preventDefault()
          void submit(() => updateAccess(user.id, access), 'Доступ сохранён, он уже действует.')
        }}
      >
        <AccessFields
          canDismiss
          companies={companies}
          isSuper={isSuper}
          onChange={setAccess}
          shops={shops}
          value={access}
        />
        <div>
          <button className={common.primaryButton} disabled={busy} type="submit">
            Сохранить доступ
          </button>
        </div>
      </form>

      {isSuper ? (
        <>
          <form
            className={styles.inlineForm}
            onSubmit={(event) => {
              event.preventDefault()
              void submit(
                () => setUserPassword(user.id, password).then(() => setPassword('')),
                'Пароль сохранён, человек вышел на всех устройствах.',
              )
            }}
          >
            <input
              aria-label="Новый пароль"
              autoComplete="new-password"
              className={common.input}
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={user.hasPassword ? 'Новый пароль, от 8 символов' : 'Пароля нет — задать, от 8 символов'}
              required
              type="text"
              value={password}
            />
            <button className={common.secondaryButton} disabled={busy} type="submit">
              {user.hasPassword ? 'Сменить пароль' : 'Задать пароль'}
            </button>
          </form>
          <div>
            {user.blocked ? (
              <button
                className={common.secondaryButton}
                disabled={busy}
                onClick={() => void submit(() => unblockUser(user.id), 'Разблокирован.')}
                type="button"
              >
                Разблокировать
              </button>
            ) : (
              <button
                className={common.dangerOutline}
                disabled={busy}
                onClick={() => void submit(() => blockUser(user.id), 'Заблокирован, все сеансы завершены.')}
                type="button"
              >
                Заблокировать
              </button>
            )}
          </div>
        </>
      ) : null}

      {error ? <p className={common.error}>{error}</p> : null}
      {notice ? (
        <p className={common.notice} role="status">
          {notice}
        </p>
      ) : null}
    </div>
  )
}
