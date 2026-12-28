import { useState, type FormEvent } from 'react'

import { scanBonusCard, type ScannedCardDto } from '../../api/loyalty'
import { QrScanner } from '../../bonus/QrScanner'
import { Button, Icon } from '../../components'
import styles from './PosOrderScreen.module.css'

export type GuestCardValue = ScannedCardDto & { code: string }

type GuestCardProps = {
  card: GuestCardValue | null
  onChange: (card: GuestCardValue | null) => void
}

/** Attaches the guest's bonus card: by camera, by hand, or with a USB scanner that types into the field. */
export function GuestCard({ card, onChange }: GuestCardProps) {
  const [scanning, setScanning] = useState(false)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function lookUp(value: string) {
    setScanning(false)
    setLoading(true)
    setError(null)
    try {
      onChange({ ...(await scanBonusCard(value)), code: value })
      setCode('')
    } catch (lookUpError) {
      setError(lookUpError instanceof Error ? lookUpError.message : 'Не удалось найти карту')
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (code.trim() && !loading) void lookUp(code.trim())
  }

  if (card) {
    return (
      <section className={styles.guest} aria-label="Бонусная карта гостя">
        <div>
          <p className={styles.guestName}>{card.customerName}</p>
          <p className={styles.hint}>
            {card.rewards > 0 ? `Бесплатных кофе: ${card.rewards} · ` : ''}
            накоплено {card.progress} из {card.goal}
          </p>
        </div>
        <button className={styles.guestButton} type="button" onClick={() => onChange(null)}>
          Убрать
        </button>
      </section>
    )
  }

  return (
    <section className={styles.guestSearch} aria-label="Бонусная карта гостя">
      {scanning ? <QrScanner className={styles.camera} onScan={(value) => void lookUp(value)} /> : null}
      <form className={styles.guestForm} onSubmit={handleSubmit}>
        <button className={styles.guestButton} type="button" onClick={() => setScanning((value) => !value)}>
          <Icon name="qr" size={18} />
          {scanning ? 'Закрыть камеру' : 'Сканировать QR'}
        </button>
        <input
          className={styles.input}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Или номер карты"
          aria-label="Номер бонусной карты"
          inputMode="numeric"
          autoComplete="off"
          maxLength={20}
        />
        <Button type="submit" disabled={!code.trim() || loading}>
          {loading ? 'Ищем…' : 'Найти'}
        </Button>
      </form>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
