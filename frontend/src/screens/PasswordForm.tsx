import { useState, type FormEvent } from 'react'

import { ApiError } from '../api/client'
import { changePassword } from '../api/user'
import { useAuth } from '../auth/AuthContext'
import { Button } from '../components'
import loginStyles from './LoginScreen.module.css'

/** Sets the first password or changes the existing one. */
export function PasswordForm({ hasPassword: initial }: { hasPassword: boolean }) {
  const { login } = useAuth()
  const [hasPassword, setHasPassword] = useState(initial)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaved(false)
    setSaving(true)
    try {
      login(await changePassword(current, next))
      setHasPassword(true)
      setCurrent('')
      setNext('')
      setSaved(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось сохранить пароль.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className={`${loginStyles.form} ${loginStyles.passwordForm}`} onSubmit={handleSubmit}>
      {hasPassword ? (
        <label className={loginStyles.field}>
          <span className={loginStyles.fieldLabel}>Текущий пароль</span>
          <input
            autoComplete="current-password"
            className={loginStyles.input}
            onChange={(event) => setCurrent(event.target.value)}
            required
            type="password"
            value={current}
          />
        </label>
      ) : null}
      <label className={loginStyles.field}>
        <span className={loginStyles.fieldLabel}>
          {hasPassword ? 'Новый пароль' : 'Пароль для входа (необязательно, от 8 символов)'}
        </span>
        <input
          autoComplete="new-password"
          className={loginStyles.input}
          minLength={8}
          onChange={(event) => setNext(event.target.value)}
          required
          type="password"
          value={next}
        />
      </label>
      {error ? <p className={loginStyles.error}>{error}</p> : null}
      {saved ? (
        <p className={loginStyles.success} role="status">
          Пароль сохранён, на других устройствах выполнен выход.
        </p>
      ) : null}
      <Button disabled={saving} type="submit" variant="light">
        {saving ? 'Сохраняем…' : hasPassword ? 'Сменить пароль' : 'Задать пароль'}
      </Button>
    </form>
  )
}
