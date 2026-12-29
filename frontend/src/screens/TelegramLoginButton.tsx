import { useCallback, useEffect, useState } from 'react'

import { pollTelegramLogin, startTelegramLogin, type AuthResponse, type TelegramLoginStart } from '../api/auth'
import { ApiError } from '../api/client'
import loginStyles from './LoginScreen.module.css'

const POLL_INTERVAL_MS = 2000
/** Refresh the link a bit before it expires, so a person never opens a dead one. */
const EXPIRY_MARGIN_SEC = 30

/**
 * The one-time link is created in advance: browsers block windows opened after an `await`,
 * and a plain link also works from an installed iOS web app. While the person is in Telegram
 * the status is polled, so coming back to the page is enough to be signed in.
 */
export function TelegramLoginButton({ onLogin }: { onLogin: (auth: AuthResponse) => void }) {
  const [start, setStart] = useState<TelegramLoginStart | null>(null)
  const [opened, setOpened] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(
    () =>
      startTelegramLogin()
        .then((next) => {
          setStart(next)
          setError(null)
        })
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Вход через Telegram сейчас недоступен')
        }),
    [],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!start || !opened) return
    const { token, expiresInSec } = start
    let stopped = false
    let busy = false

    async function tick() {
      if (stopped || busy || document.visibilityState !== 'visible') return
      busy = true
      try {
        const result = await pollTelegramLogin(token)
        if (stopped) return
        if (result.status === 'ok') {
          stopped = true
          onLogin(result.auth)
        } else if (result.status === 'expired') {
          setOpened(false)
          await refresh()
        }
      } catch (err) {
        // 4xx is a final answer (e.g. the account is blocked); otherwise the next tick retries.
        if (!stopped && err instanceof ApiError && err.status < 500) {
          stopped = true
          setOpened(false)
          await refresh()
          setError(err.message)
        }
      } finally {
        busy = false
      }
    }

    const poll = () => void tick()
    const interval = window.setInterval(poll, POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', poll)
    const expiry = window.setTimeout(poll, expiresInSec * 1000)
    return () => {
      stopped = true
      window.clearInterval(interval)
      window.clearTimeout(expiry)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [start, opened, onLogin, refresh])

  // An unused link goes stale while the page just sits open.
  useEffect(() => {
    if (!start || opened) return
    const timer = window.setTimeout(() => void refresh(), (start.expiresInSec - EXPIRY_MARGIN_SEC) * 1000)
    return () => window.clearTimeout(timer)
  }, [start, opened, refresh])

  const deepLink = start?.botUrl.replace(/^https:\/\/t\.me\/([^?]+)\?start=(.+)$/, 'tg://resolve?domain=$1&start=$2')

  return (
    <div className={loginStyles.telegram}>
      {start ? (
        <a
          className={loginStyles.telegramButton}
          href={start.botUrl}
          onClick={() => setOpened(true)}
          rel="noopener noreferrer"
          target="_blank"
        >
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="12" fill="#229ED9" />
            <path fill="white" d="M5 11.6 18 6.5q1-.3.8.9l-2 10q-.2.9-1.1.4l-4.6-3.4q-.6-.4 0-1l4.5-4q.4-.5-.3-.2l-6.1 3.9q-.5.3-1.2.1l-3-1q-.7-.3 0-.6" />
          </svg>
          Войти через Telegram
        </a>
      ) : (
        <span aria-disabled="true" className={loginStyles.telegramButton} role="link">
          {error ? 'Telegram недоступен' : 'Готовим вход через Telegram…'}
        </span>
      )}
      {error && start ? <p className={loginStyles.error}>{error}</p> : null}
      {opened ? (
        <p className={loginStyles.telegramHint} role="status">
          В боте нажмите «Старт», затем «Войти», и вернитесь сюда. Telegram не открылся?{' '}
          <a href={deepLink}>Открыть в приложении</a>
        </p>
      ) : null}
    </div>
  )
}
