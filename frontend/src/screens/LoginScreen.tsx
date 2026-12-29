import { useCallback, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { GOOGLE_SIGN_IN_URL, loginWithPassword, requestCode, verifyCode, type AuthResponse } from '../api/auth'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { defaultLandingPath } from '../auth/permissions'
import { Button } from '../components'
import { GoogleMark } from '../components/GoogleMark'
import { TelegramLoginButton } from './TelegramLoginButton'
import loginStyles from './LoginScreen.module.css'

type Step = 'email' | 'code' | 'password'

export function LoginScreen() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const requestedPath = (location.state as { from?: Location } | null)?.from?.pathname ?? null

  const completeLogin = useCallback(
    (auth: AuthResponse) => {
      login(auth)
      // Honour an explicit destination the user was redirected away from.
      navigate(requestedPath ?? defaultLandingPath(auth.role), { replace: true })
    },
    [login, navigate, requestedPath],
  )

  async function handlePassword(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      completeLogin(await loginWithPassword(email, password))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось войти. Попробуйте ещё раз.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleRequestCode(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const response = await requestCode(email)
      const nextDevCode = import.meta.env.DEV ? (response.devCode ?? null) : null
      setDevCode(nextDevCode)
      setCode(nextDevCode ?? '')
      setStep('code')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось отправить код. Попробуйте ещё раз.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleVerifyCode(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      completeLogin(await verifyCode(email, code))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Неверный код. Попробуйте ещё раз.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className={loginStyles.loginScreen} aria-labelledby="login-title">
      <div className={loginStyles.cover}>
        <div className={loginStyles.brand}>
          <svg width="42" height="42" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 16h26v4a13 13 0 0 1-26 0zM30 17h2a5 5 0 1 1 0 10h-4M4 36h28M12 11c4-4-4-4 0-8m6 8c4-4-4-4 0-8m6 8c4-4-4-4 0-8" />
          </svg>
          Coffee Shop
        </div>
        <p>Кофе ждёт.<br /><em>Вы — нет.</em></p>
      </div>
      <div className={loginStyles.panel}>
        <div className={loginStyles.header}>
          <h1 id="login-title">
            {step === 'email' ? 'Добро пожаловать' : step === 'password' ? 'Вход по паролю' : devCode ? 'Код готов' : 'Проверьте почту'}
          </h1>
          <p>
            {step === 'code'
              ? devCode
                ? `Вход для ${email}. Код уже подставлен, нажмите «Войти».`
                : `Код отправлен на ${email}. Введите 6 цифр из письма.`
              : step === 'password'
                ? 'Введите почту и пароль.'
                : 'Войдите, чтобы заказать кофе заранее.'}
          </p>
          {devCode ? (
            <p className={loginStyles.devHint}>Локальный режим · письмо не отправляется</p>
          ) : null}
        </div>

        {step === 'email' ? (
          <form className={loginStyles.form} onSubmit={handleRequestCode}>
            <label className={loginStyles.field}>
              <span className={loginStyles.fieldLabel}>Электронная почта</span>
              <input
                autoComplete="email"
                className={loginStyles.input}
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>

            {error && <p className={loginStyles.error}>{error}</p>}

            <Button disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Отправляем...' : 'Получить код'}
            </Button>

            <p className={loginStyles.divider}>или</p>

            <TelegramLoginButton onLogin={completeLogin} />

            <Button
              className={loginStyles.googleButton}
              disabled={isSubmitting}
              onClick={() => window.location.assign(GOOGLE_SIGN_IN_URL)}
              variant="light"
            >
              <GoogleMark />
              Войти через Google
            </Button>

            <button
              className={loginStyles.linkAction}
              onClick={() => {
                setStep('password')
                setError(null)
              }}
              type="button"
            >
              Войти по паролю
            </button>
          </form>
        ) : step === 'password' ? (
          <form className={loginStyles.form} onSubmit={handlePassword}>
            <label className={loginStyles.field}>
              <span className={loginStyles.fieldLabel}>Email</span>
              <input
                autoComplete="username"
                autoFocus
                className={loginStyles.input}
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>

            <label className={loginStyles.field}>
              <span className={loginStyles.fieldLabel}>Пароль</span>
              <input
                autoComplete="current-password"
                className={loginStyles.input}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>

            {error && <p className={loginStyles.error}>{error}</p>}

            <Button disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Проверяем...' : 'Войти'}
            </Button>

            <button
              className={loginStyles.linkAction}
              onClick={() => {
                setStep('email')
                setPassword('')
                setError(null)
              }}
              type="button"
            >
              Другой способ входа
            </button>
          </form>
        ) : (
          <form className={loginStyles.form} onSubmit={handleVerifyCode}>
            <label className={loginStyles.field}>
              <span className={loginStyles.fieldLabel}>{devCode ? 'Код входа' : 'Код из письма'}</span>
              <input
                autoComplete="one-time-code"
                autoFocus
                className={loginStyles.input}
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                pattern="\d{6}"
                placeholder="000000"
                required
                type="text"
                value={code}
              />
            </label>

            {error && <p className={loginStyles.error}>{error}</p>}

            <Button disabled={isSubmitting || code.length !== 6} type="submit">
              {isSubmitting ? 'Проверяем...' : 'Войти'}
            </Button>

            <button
              className={loginStyles.linkAction}
              disabled={isSubmitting}
              onClick={() => {
                setStep('email')
                setCode('')
                setError(null)
              }}
              type="button"
            >
              Изменить email
            </button>
          </form>
        )}
      </div>
    </section>
  )
}
