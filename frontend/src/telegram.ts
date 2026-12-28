type TelegramWebApp = {
  initData: string
  ready(): void
  expand(): void
}

function getWebApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp
}

/** Signed launch data; empty when the app is opened outside Telegram. */
export function getTelegramInitData(): string {
  return getWebApp()?.initData ?? ''
}

/** Inside Telegram: tell the client the app is ready and open it full height. */
export function initTelegramWebApp() {
  const webApp = getWebApp()
  if (webApp?.initData) {
    webApp.ready()
    webApp.expand()
  }
}
