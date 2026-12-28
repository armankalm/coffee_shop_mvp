import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { loginWithTelegram, type AuthResponse } from '../api/auth'
import { disablePush } from '../push/push'
import { getTelegramInitData } from '../telegram'

const STORAGE_KEY = 'drinkit.auth'

export type AuthSession = {
  accessToken: string
  refreshToken: string
  email: string
  role: string
  permissions?: string[]
}

type AuthContextValue = {
  session: AuthSession | null
  /** True while a Telegram Mini App auto sign-in is in flight. */
  initializing: boolean
  login: (auth: AuthResponse) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isNonEmptyString)
}

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Partial<AuthSession>

  return (
    isNonEmptyString(candidate.accessToken) &&
    isNonEmptyString(candidate.refreshToken) &&
    isNonEmptyString(candidate.email) &&
    isNonEmptyString(candidate.role) &&
    (candidate.permissions === undefined || isStringArray(candidate.permissions))
  )
}

function readStoredSession(): AuthSession | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as unknown
    return isAuthSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

function toSession(auth: AuthResponse): AuthSession {
  const nextSession: AuthSession = {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    email: auth.email,
    role: auth.role,
  }
  if (auth.permissions) {
    nextSession.permissions = auth.permissions
  }
  return nextSession
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readStoredSession())
  // Opened as a Telegram Mini App without a session: sign in with Telegram before guarding routes.
  const [initializing, setInitializing] = useState(() => !session && getTelegramInitData() !== '')

  useEffect(() => {
    if (!initializing) return
    let cancelled = false
    loginWithTelegram(getTelegramInitData())
      .then((auth) => {
        if (cancelled) return
        const nextSession = toSession(auth)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession))
        setSession(nextSession)
      })
      // On failure fall back to the regular login screen.
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setInitializing(false)
      })
    return () => {
      cancelled = true
    }
  }, [initializing])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      initializing,
      login: (auth) => {
        const nextSession = toSession(auth)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession))
        setSession(nextSession)
      },
      logout: () => {
        // Stop order pushes on this device so the next account signed in here doesn't get them.
        void disablePush().catch(() => undefined)
        localStorage.removeItem(STORAGE_KEY)
        setSession(null)
      },
    }),
    [session, initializing],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
