// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cleanupDocument, clickElement, findButton, renderIntoDocument } from '../testUtils/dom'

/** The module keeps the browser's one-time event, so each test loads it afresh. */
async function setup() {
  vi.resetModules()
  const install = await import('../install')
  const { InstallAppCard } = await import('./InstallAppCard')
  install.listenForInstallPrompt()
  await renderIntoDocument(<InstallAppCard />)
}

describe('InstallAppCard', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: false })))

  afterEach(async () => {
    await cleanupDocument()
    vi.unstubAllGlobals()
  })

  it('opens the browser install dialog and disappears once installed', async () => {
    await setup()
    const prompt = vi.fn().mockResolvedValue(undefined)
    await act(async () => {
      window.dispatchEvent(
        Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) }),
      )
    })
    await clickElement(findButton('Добавить на рабочий стол'))
    expect(prompt).toHaveBeenCalledOnce()

    await act(async () => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(document.querySelector('button')).toBeNull()
  })

  it('explains the steps when the browser has no install dialog', async () => {
    await setup()
    await clickElement(findButton('Добавить на рабочий стол'))
    expect(document.body.textContent).toContain('Откройте меню браузера')
  })

  it('is hidden inside the installed app', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    await setup()
    expect(document.querySelector('button')).toBeNull()
  })
})
