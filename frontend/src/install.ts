import { useSyncExternalStore } from 'react'

import { getTelegramInitData } from './telegram'

/** Chromium only: lets a page button open the browser's own install dialog. */
type InstallPromptEvent = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * - `prompt`: one tap opens the install dialog.
 * - `ios`, `manual`: the browser has no such dialog, so only instructions can be shown.
 * - `hidden`: already running as an app (or inside Telegram).
 */
export type InstallMode = 'prompt' | 'ios' | 'manual' | 'hidden'

let promptEvent: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Call before rendering: the browser fires the event once, long before the profile is opened. */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    installed = true
    notify()
  })
}

export function isAppleMobile() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function getInstallMode(): InstallMode {
  if (installed || isStandalone() || getTelegramInitData()) return 'hidden'
  if (promptEvent) return 'prompt'
  return isAppleMobile() ? 'ios' : 'manual'
}

export function useInstallMode() {
  return useSyncExternalStore<InstallMode>(subscribe, getInstallMode, () => 'hidden')
}

export async function showInstallPrompt() {
  const event = promptEvent
  if (!event) return
  // The event works only once; after a refusal the browser may send a new one.
  promptEvent = null
  await event.prompt()
  await event.userChoice
  notify()
}
