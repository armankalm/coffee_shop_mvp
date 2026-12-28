// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '../api/auth'
import { ApiError } from '../api/client'
import { cleanupDocument, clickElement, renderIntoDocument } from '../testUtils/dom'
import { TelegramLoginButton } from './TelegramLoginButton'

const AUTH = { accessToken: 'a', refreshToken: 'r', email: 'tg1@telegram.user', role: 'USER' }

const loginLink = () => document.querySelector('a')!
const flush = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('TelegramLoginButton', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(authApi, 'startTelegramLogin').mockResolvedValue({
      token: 'tok',
      botUrl: 'https://t.me/coffee_bot?start=login_tok',
      expiresInSec: 600,
    })
  })

  afterEach(async () => {
    await cleanupDocument()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('polls only after the bot was opened and signs in once confirmed', async () => {
    const poll = vi
      .spyOn(authApi, 'pollTelegramLogin')
      .mockResolvedValueOnce({ status: 'pending' })
      .mockResolvedValue({ status: 'ok', auth: AUTH })
    const onLogin = vi.fn()
    await renderIntoDocument(<TelegramLoginButton onLogin={onLogin} />)
    await flush(5000)
    expect(poll).not.toHaveBeenCalled()

    expect(loginLink().getAttribute('href')).toBe('https://t.me/coffee_bot?start=login_tok')
    await clickElement(loginLink())
    expect(document.querySelector('[role=status] a')!.getAttribute('href')).toBe(
      'tg://resolve?domain=coffee_bot&start=login_tok',
    )

    await flush(2000)
    expect(onLogin).not.toHaveBeenCalled()
    await flush(6000)
    expect(onLogin).toHaveBeenCalledExactlyOnceWith(AUTH)
    expect(poll).toHaveBeenCalledTimes(2)
  })

  it('shows why a blocked account cannot sign in', async () => {
    vi.spyOn(authApi, 'pollTelegramLogin').mockRejectedValue(new ApiError(403, 'Аккаунт заблокирован'))
    await renderIntoDocument(<TelegramLoginButton onLogin={vi.fn()} />)
    await flush()
    await clickElement(loginLink())
    await flush(2000)

    expect(document.body.textContent).toContain('Аккаунт заблокирован')
  })
})
