type TelegramWebApp = {
  initData: string
  ready(): void
  expand(): void
  /** Missing in Telegram clients older than Bot API 7.7. */
  disableVerticalSwipes?(): void
}

function getWebApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp
}

/** Signed launch data; empty when the app is opened outside Telegram. */
export function getTelegramInitData(): string {
  return getWebApp()?.initData ?? ''
}

/** A plain link opened in Telegram's built-in browser on iOS, as opposed to a Mini App. */
export function isTelegramIosBrowser(): boolean {
  return 'TelegramWebviewProxy' in window && !getTelegramInitData() && /iPhone|iPad|iPod/.test(navigator.userAgent)
}

/** Inside Telegram: tell the client the app is ready and open it full height. */
export function initTelegramWebApp() {
  if (isTelegramIosBrowser()) document.documentElement.dataset.telegramBrowser = ''
  const webApp = getWebApp()
  if (webApp?.initData) {
    webApp.ready()
    webApp.expand()
    // Pulling the page down would otherwise minimize the app.
    webApp.disableVerticalSwipes?.()
  }
}
