import { useEffect, useRef, useState } from 'react'

import { getMyBonusCard, type BonusCardDto } from '../api/loyalty'
import { Icon } from '../components'
import screen from '../screens/Cream.module.css'
import { QrCode } from './QrCode'
import styles from './Bonus.module.css'

function title(card: BonusCardDto) {
  if (card.rewards === 1) return 'Бесплатный кофе ждёт вас'
  if (card.rewards > 1) return `Бесплатных кофе: ${card.rewards}`
  return `До бесплатного кофе: ${card.goal - card.progress}`
}

function note(card: BonusCardDto) {
  const parts = [
    card.rewards > 0
      ? `К следующему: ${card.progress} из ${card.goal}`
      : `${card.progress} из ${card.goal} — восьмой в подарок`,
  ]
  if (card.pending > 0) parts.push(`+${card.pending} после выдачи заказа`)
  return parts.join(' · ')
}

/** Progress to the free coffee and the QR code for the barista. `refreshKey` reloads it after order changes. */
export function BonusCard({ refreshKey }: { refreshKey?: string }) {
  const [card, setCard] = useState<BonusCardDto | null>(null)
  const [qrOpen, setQrOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    getMyBonusCard()
      .then((loaded) => {
        if (!cancelled) setCard(loaded)
      })
      .catch(() => {
        // The card is an extra on the page: keep the last known state.
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  if (!card) return null

  return (
    <section className={styles.bonus} aria-label="Бонусная карта">
      <div className={styles.head}>
        <div>
          <h2 className={styles.title}>{title(card)}</h2>
          <p className={screen.muted}>{note(card)}</p>
        </div>
        <button className={styles.qrButton} type="button" onClick={() => setQrOpen(true)}>
          <Icon name="qr" size={26} />
          Мой QR
        </button>
      </div>
      <div className={styles.cups} aria-hidden="true">
        {Array.from({ length: card.goal }, (_, index) => (
          <span key={index} data-filled={card.rewards > 0 || index < card.progress}>
            <Icon name="cup" size={16} />
          </span>
        ))}
        <span className={styles.gift} data-filled={card.rewards > 0}>
          <Icon name="gift" size={16} />
        </span>
      </div>
      {qrOpen ? <QrSheet card={card} onClose={() => setQrOpen(false)} /> : null}
    </section>
  )
}

/** Only the QR code, for pages that already show the guest's progress. */
export function QrButton() {
  const [card, setCard] = useState<BonusCardDto | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function open() {
    setBusy(true)
    setFailed(false)
    try {
      setCard(await getMyBonusCard())
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className={`${screen.btn} ${screen.btnSecondary}`} type="button" disabled={busy} onClick={() => void open()}>
        <Icon name="qr" size={20} /> {failed ? 'QR не загрузился. Повторить' : 'Показать QR на кассе'}
      </button>
      {card ? <QrSheet card={card} onClose={() => setCard(null)} /> : null}
    </>
  )
}

function QrSheet({ card, onClose }: { card: BonusCardDto; onClose: () => void }) {
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sheetRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div className={screen.dim} onClick={onClose} aria-hidden="true" />
      <div className={screen.sheet} role="dialog" aria-modal="true" aria-labelledby="bonus-qr-title" tabIndex={-1} ref={sheetRef}>
        <div className={screen.grab} aria-hidden="true" />
        <h2 className={screen.sheetTitle} id="bonus-qr-title">
          Покажите бариста
        </h2>
        <QrCode className={styles.qr} value={card.code} label="QR-код бонусной карты" />
        <p className={styles.code}>{card.code.replace(/(\d{3})(\d{3})(\d+)/, '$1 $2 $3')}</p>
        <p className={`${screen.muted} ${styles.center}`}>
          Каждый оплаченный кофе — плюс один, после {card.goal} следующий бесплатно. Карта действует во всех кофейнях.
        </p>
        <div className={screen.sheetActions}>
          <button className={`${screen.btn} ${screen.btnGhost}`} type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </>
  )
}
