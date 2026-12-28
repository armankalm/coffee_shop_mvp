import { API_BASE_URL, apiPost } from './client'

export type AuthResponse = {
  accessToken: string
  refreshToken: string
  email: string
  role: string
  permissions?: string[]
}

export function requestCode(email: string) {
  return apiPost<{ message: string; devCode?: string }>('/auth/request-code', { email })
}

/** Full-page redirect target: the backend sends the browser on to Google. */
export const GOOGLE_SIGN_IN_URL = `${API_BASE_URL}/auth/oauth/google`

/** Telegram Mini App sign-in with the signed `Telegram.WebApp.initData`. */
export function loginWithTelegram(initData: string) {
  return apiPost<AuthResponse>('/auth/telegram', { initData })
}

export function loginWithPassword(email: string, password: string) {
  return apiPost<AuthResponse>('/auth/password', { email, password })
}

export type TelegramLoginStart = { token: string; botUrl: string; expiresInSec: number }
export type TelegramLoginStatus = { status: 'pending' | 'expired' } | { status: 'ok'; auth: AuthResponse }

/** Browser sign-in through the bot: open `botUrl`, then poll the status with the token. */
export function startTelegramLogin() {
  return apiPost<TelegramLoginStart>('/auth/telegram/start')
}

export function pollTelegramLogin(token: string) {
  return apiPost<TelegramLoginStatus>('/auth/telegram/status', { token })
}

export function verifyCode(email: string, code: string) {
  return apiPost<AuthResponse>('/auth/verify-code', { email, code })
}
