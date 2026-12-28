import { useState } from 'react'

import { Icon } from '../components'
import { showInstallPrompt, useInstallMode } from '../install'
import styles from './Cream.module.css'

const INSTRUCTIONS = {
  ios: 'Откройте сайт в Safari, нажмите «Поделиться», затем «На экран „Домой“».',
  manual: 'Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».',
}

/** Puts the site on the home screen / desktop. Not shown when it is already opened as an app. */
export function InstallAppCard() {
  const mode = useInstallMode()
  const [showHelp, setShowHelp] = useState(false)

  if (mode === 'hidden') return null

  return (
    <div>
      <button
        aria-expanded={mode === 'prompt' ? undefined : showHelp}
        className={`${styles.card} ${styles.cardButton}`}
        onClick={() => (mode === 'prompt' ? void showInstallPrompt() : setShowHelp((value) => !value))}
        type="button"
      >
        <span className={`${styles.cardIcon} ${styles.cardIconSoft}`}>
          <Icon name="plus" />
        </span>
        <span className={styles.cardBody}>
          <span className={styles.cardTitle}>Добавить на рабочий стол</span>
          <span className={styles.cardMeta}>Открывается как приложение</span>
        </span>
        <Icon name={mode === 'prompt' ? 'right' : 'down'} size={18} className={styles.chevron} />
      </button>
      {mode !== 'prompt' && showHelp ? (
        <p className={styles.installHelp} role="status">
          {INSTRUCTIONS[mode]}
        </p>
      ) : null}
    </div>
  )
}
