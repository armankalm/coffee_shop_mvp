import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { applyInvite, getProgress, reviewOrder, type Offer, type Progress } from '../api/ranks'
import { Icon } from '../components'
import { useShop } from '../shop/ShopContext'
import screen from '../screens/Cream.module.css'
import { BonusCard } from './BonusCard'
import styles from './Rank.module.css'

const reasons: Record<string, string> = {
  FIRST: 'Первый заказ', ORDER: 'Выданный заказ', SHOP: 'Новая кофейня', DRINK: 'Новый напиток',
  STREAK: 'Три дня подряд', PROFILE: 'Имя и телефон', INVITE: 'Первый заказ друга', REVIEW: 'Отзыв',
}
const states: Record<Offer['state'], string> = {
  READY: 'Можно получить по QR', USED: 'Получено', FUTURE: 'Впереди', PRIOR: 'Уровень получен до запуска',
  PAUSED: 'Верните уровень', OTHER: 'Только на этом уровне',
}
const date = (value: string) => new Date(value).toLocaleDateString('ru-RU', { timeZone: 'Asia/Almaty' })

function useRank(details: boolean, refreshKey?: string) {
  const { shop } = useShop()
  const [data, setData] = useState<Progress>()
  const [error, setError] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let current = true
    function refresh() {
      getProgress(shop?.id, details).then(result => {
        if (!current) return
        setData(result)
        setError(false)
        const key = 'coffee.rank.' + result.userId
        const previous = localStorage.getItem(key)
        if (previous && Number(previous) < result.tier) setCelebrate(true)
        localStorage.setItem(key, String(result.tier))
      }).catch(() => { if (current) setError(true) })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      current = false
      window.removeEventListener('focus', refresh)
    }
  }, [shop?.id, details, refreshKey, version])
  return { shop, data, error, celebrate, reload: () => setVersion(v => v + 1) }
}

function Meter({ data, celebrate }: { data: Progress; celebrate: boolean }) {
  const current = data.tiers[data.tier - 1]!
  const next = data.tiers[data.tier]
  const ready = data.local?.offers.filter(o => o.state === 'READY').length
  const upcoming = data.local?.offers.find(o => o.state === 'FUTURE')
  return (
    <div className={styles.meter}>
      {celebrate && <strong className={styles.celebrate} role="status">Поздравляем с новым уровнем!</strong>}
      <div className={styles.row}>
        <strong className={styles.title}><small className={styles.label}>Мой рейтинг</small>{current.name}</strong>
        <span className={styles.badge}>Ур. {data.tier} из {data.tiers.length}</span>
      </div>
      <progress aria-label="Прогресс уровня" value={next ? data.points - current.threshold : 1}
        max={next ? next.threshold - current.threshold : 1} />
      <div className={styles.row}>
        <span>{data.points} {next ? 'из ' + next.threshold : ''} зёрен</span>
        <span>{next ? 'До повышения ещё ' + (next.threshold - data.points) : 'Высший уровень'}</span>
      </div>
      {ready ? <b>Доступно привилегий · {ready}</b> : upcoming ?
        <b>На уровне {upcoming.perk.tier} · {upcoming.perk.title}</b> : null}
    </div>
  )
}

export function RankCard({ refreshKey }: { refreshKey?: string }) {
  const { data, celebrate, error, reload } = useRank(false, refreshKey)
  if (!data && error) return (
    <button type="button" className={styles.action} onClick={reload}>Не удалось загрузить рейтинг. Повторить</button>
  )
  if (!data) return <div className={styles.panel} role="status">Загружаем рейтинг…</div>
  return (
    <Link className={styles.link} to="/profile/rank">
      <Meter data={data} celebrate={celebrate} />
      <Icon name="right" size={20} />
    </Link>
  )
}

function Extras({ data, reload }: { data: Progress; reload: () => void }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    try {
      await action()
      setMessage(success)
      reload()
    } catch {
      setMessage('Не удалось выполнить действие. Проверьте данные и попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={styles.panel}>
      <h2>Как получать зёрна</h2>
      <p>+20 за каждый выданный заказ, ещё +50 за первый. +30 за первую покупку в каждой кофейне, +10 за каждый новый напиток. За каждые три дня заказов подряд +50.</p>
      <Link to="/profile/edit">Указать имя и телефон · +20 один раз</Link>
      <details>
        <summary>Пригласить друга · +100</summary>
        <p>Отправьте код другу. Он должен ввести его здесь до получения первого заказа. Когда заказ выдадут, зёрна получите вы.</p>
        <code>{data.inviteCode}</code>
        <button className={styles.action} disabled={busy} onClick={() => void run(
          () => navigator.clipboard.writeText(data.inviteCode!), 'Код скопирован',
        )}>Скопировать код</button>
        {data.canInvite && (
          <form onSubmit={event => {
            event.preventDefault()
            const code = String(new FormData(event.currentTarget).get('code')).trim()
            void run(() => applyInvite(code), 'Код принят')
          }}>
            <label>Введите код друга<input name="code" required maxLength={36} /></label>
            <button className={styles.action} disabled={busy}>Применить</button>
          </form>
        )}
      </details>
      <details>
        <summary>Оставить отзыв · +10 за заказ</summary>
        {data.reviewable.length ? (
          <form key={data.reviewable[0]} onSubmit={event => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            void run(() => reviewOrder(Number(form.get('order')), Number(form.get('stars')), String(form.get('feedback'))),
              'Спасибо за отзыв! +10 зёрен')
          }}>
            <label>Заказ<select name="order">{data.reviewable.map(id => {
              const entry = data.history.find(e => e.reason === 'ORDER' && e.source === id)
              return <option value={id} key={id}>№{id} · {entry && date(entry.earnedAt)}</option>
            })}</select></label>
            <label>Оценка<select name="stars" required defaultValue="">
              <option value="" disabled>Выберите оценку</option>
              {[5,4,3,2,1].map(n => <option key={n} value={n}>{n} из 5</option>)}
            </select></label>
            <label>Комментарий<textarea name="feedback" maxLength={500} /></label>
            <button className={styles.action} disabled={busy}>Отправить отзыв</button>
          </form>
        ) : <p>Пока нет заказов для оценки.</p>}
      </details>
      {message && <span role="status">{message}</span>}
    </section>
  )
}

export function RankScreen() {
  const { data, shop, celebrate, error, reload } = useRank(true)
  const local = data?.local
  return (
    <section className={screen.screen}>
      <Link to="/profile" className={screen.textLink}>← Профиль</Link>
      <h1 className={screen.pageTitle}>Мои достижения</h1>
      {error ? <button className={styles.action} onClick={reload}>Не удалось загрузить. Повторить</button> :
        !data ? <p role="status">Загружаем…</p> : (
          <>
            <div className={styles.panel}>
              <Meter data={data} celebrate={celebrate} />
              <div className={styles.row}>
                <span>Заказы · {data.orders}</span><span>Кофейни · {data.shops}</span><span>Напитки · {data.drinks}</span>
              </div>
            </div>
            <section className={styles.panel}>
              <h2>{local ? 'Привилегии · ' + shop?.name : 'Уровни'}</h2>
              {local && (
                <>
                  <b>Здесь вы на уровне {local.tier} · {data.tiers[local.tier - 1]?.name}</b>
                  {local.idleDays > 0 && <p>Каждые {local.idleDays} дн. без заказов здесь местный уровень снижается на {local.dropSteps}.
                    {local.nextDrop && ' Следующее снижение ' + date(local.nextDrop) + '.'} Получите заказ здесь, чтобы восстановить уровень. Общие зёрна сохраняются.</p>}
                  <p>Добавьте товар или добавку в заказ и выберите одну награду в корзине. На кассе покажите QR. Ежемесячные привилегии обновляются 1-го числа и действуют на текущем местном уровне.</p>
                </>
              )}
              {data.tiers.map((tier, i) => {
                const offer = local?.offers.find(o => o.perk.tier === i + 1)
                return (
                  <div className={styles.level} key={tier.name} aria-current={i + 1 === data.tier ? 'step' : undefined}>
                    <div className={styles.row}><b>{i + 1}. {tier.name}</b><span>{tier.threshold}</span></div>
                    {offer && <span>{offer.perk.title} · {offer.perk.monthly ? 'ежемесячно' : 'один раз'}
                      <br /><strong>{(offer.perk.discountPercent || offer.perk.giftKind) && offer.state === 'READY' ? 'В корзине или на кассе' : states[offer.state]}</strong>
                      {offer.perk.giftKind === 'PRODUCT' && offer.state === 'READY' && <Link to={'/product/' + offer.perk.giftId}> · Открыть товар</Link>}
                    </span>}
                  </div>
                )
              })}
            </section>
            {local && <BonusCard />}
            <Extras data={data} reload={reload} />
            <section className={styles.panel}>
              <h2>История начислений</h2>
              {!data.history.length && <p>Первые начисления появятся здесь.</p>}
              {data.history.map(e => (
                <div className={styles.row} key={e.reason + ':' + e.source}>
                  <span>{reasons[e.reason]}<br /><small>{date(e.earnedAt)}</small></span><b>+{e.points}</b>
                </div>
              ))}
            </section>
          </>
        )}
    </section>
  )
}
