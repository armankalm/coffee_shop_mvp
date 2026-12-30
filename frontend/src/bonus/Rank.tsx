import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { applyInvite, getProgress, reviewOrder, type Offer, type Progress } from '../api/ranks'
import { Icon } from '../components'
import type { IconName } from '../components/Icon/Icon'
import { plural } from '../format'
import { useShop } from '../shop/ShopContext'
import screen from '../screens/Cream.module.css'
import { QrButton } from './BonusCard'
import { CoffeeCup } from './CoffeeCup'
import { LevelUp } from './LevelUp'
import { canOrder, usePickReward } from './pickedReward'
import styles from './Rank.module.css'
import { RewardPhoto } from './RewardPhoto'

const reasons: Record<string, string> = {
  FIRST: 'Первый заказ', ORDER: 'Заказ', SHOP: 'Новая кофейня', DRINK: 'Новый напиток',
  STREAK: 'Три дня подряд', PROFILE: 'Имя и телефон', INVITE: 'Первый заказ друга', REVIEW: 'Отзыв',
}
const states: Record<Offer['state'], string> = {
  READY: 'Можно забрать', USED: 'Получено', FUTURE: 'Впереди', PRIOR: 'Уровень получен до запуска',
  PAUSED: 'Верните уровень', OTHER: 'Только на этом уровне',
}
const date = (value: string) => new Date(value).toLocaleDateString('ru-RU', { timeZone: 'Asia/Almaty', day: 'numeric', month: 'long' })
const beans = (count: number) => `${count.toLocaleString('ru-RU')} ${plural(count, 'зерно', 'зерна', 'зёрен')}`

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
  return { shop, data, error, celebrate, closeCelebration: () => setCelebrate(false), reload: () => setVersion(v => v + 1) }
}

function Meter({ data }: { data: Progress }) {
  const current = data.tiers[data.tier - 1]!
  const next = data.tiers[data.tier]
  const ready = data.local?.offers.filter(o => o.state === 'READY').length
  const upcoming = data.local?.offers.find(o => o.state === 'FUTURE')
  return (
    <div className={styles.meter}>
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
  const { data, celebrate, closeCelebration, error, reload } = useRank(false, refreshKey)
  if (!data && error) return (
    <button type="button" className={`${screen.btn} ${screen.btnSecondary}`} onClick={reload}>Не удалось загрузить рейтинг. Повторить</button>
  )
  if (!data) return <div className={styles.panel} role="status">Загружаем рейтинг…</div>
  return (
    <>
      <Link className={styles.link} to="/profile/rank">
        <Meter data={data} />
        <Icon name="right" size={20} />
      </Link>
      {celebrate && <LevelUp data={data} onClose={closeCelebration} />}
    </>
  )
}

function Earn({ icon, points, title }: { icon: IconName; points: number; title: string }) {
  return (
    <li className={styles.tile}>
      <span className={styles.tileTop}><Icon name={icon} size={22} /><strong>+{points}</strong></span>
      {title}
    </li>
  )
}

function ActionBody({ icon, points, title, note }: { icon: IconName; points: number; title: string; note: string }) {
  return (
    <>
      <Icon name={icon} size={22} />
      <span className={styles.actionText}><strong>{title}</strong><small>{note}</small></span>
      <strong className={styles.points}>+{points}</strong>
      <Icon name="right" size={18} className={styles.chevron} />
    </>
  )
}

function Extras({ data, reload }: { data: Progress; reload: () => void }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const earned = (reason: string) => data.history.some(e => e.reason === reason)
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
    <section className={styles.section}>
      <h2>Как получить зёрна</h2>
      <ul className={styles.tiles}>
        {!earned('FIRST') && <Earn icon="gift" points={50} title="Первый заказ" />}
        <Earn icon="bag" points={20} title="Каждый заказ" />
        <Earn icon="cup" points={10} title="Новый напиток" />
        <Earn icon="pin" points={30} title="Новая кофейня" />
        <Earn icon="flame" points={50} title="Заказы три дня подряд" />
      </ul>
      {!earned('PROFILE') && (
        <Link className={styles.action} to="/profile/edit">
          <ActionBody icon="user" points={20} title="Заполнить профиль" note="Имя и телефон, один раз" />
        </Link>
      )}
      <details className={styles.details}>
        <summary><ActionBody icon="userPlus" points={100} title="Позвать друга" note="После его первого заказа" /></summary>
        <p>Отправьте код другу. Он должен ввести его здесь до получения первого заказа. Когда заказ выдадут, зёрна получите вы.</p>
        <code>{data.inviteCode}</code>
        <button className={`${screen.btn} ${screen.btnPrimary}`} disabled={busy} onClick={() => void run(
          () => navigator.clipboard.writeText(data.inviteCode!), 'Код скопирован',
        )}>Скопировать код</button>
        {data.canInvite && (
          <form onSubmit={event => {
            event.preventDefault()
            const code = String(new FormData(event.currentTarget).get('code')).trim()
            void run(() => applyInvite(code), 'Код принят')
          }}>
            <label>Введите код друга<input name="code" required maxLength={36} /></label>
            <button className={`${screen.btn} ${screen.btnPrimary}`} disabled={busy}>Применить</button>
          </form>
        )}
      </details>
      <details className={styles.details}>
        <summary><ActionBody icon="star" points={10} title="Оценить заказ"
          note={data.reviewable.length ? 'Ждут отзыва: ' + data.reviewable.length : 'Пока нечего оценивать'} /></summary>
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
            <button className={`${screen.btn} ${screen.btnPrimary}`} disabled={busy}>Отправить отзыв</button>
          </form>
        ) : <p>Пока нет заказов для оценки.</p>}
      </details>
      {message && <span role="status">{message}</span>}
    </section>
  )
}

function Hero({ data }: { data: Progress }) {
  const current = data.tiers[data.tier - 1]!
  const next = data.tiers[data.tier]
  const perk = data.local?.offers.find(o => o.perk.tier === data.tier + 1)?.perk
  return (
    <section className={styles.hero} aria-label="Мой уровень">
      <div className={styles.heroTop}>
        <div>
          <span>Уровень {data.tier} из {data.tiers.length}</span>
          <h2>{current.name}</h2>
          <strong>{beans(data.points)}</strong>
        </div>
        <CoffeeCup size={132} share={next ? (data.points - current.threshold) / (next.threshold - current.threshold) : 1} />
      </div>
      <div className={styles.goal}>
        {perk && <RewardPhoto perk={perk} />}
        <span>
          {next ? (
            <>
              <strong>Ещё {beans(next.threshold - data.points)} до уровня «{next.name}»</strong>
              {perk && <small>Награда: {perk.title}</small>}
            </>
          ) : <strong>Это высший уровень</strong>}
        </span>
      </div>
    </section>
  )
}

function Stat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return <li className={styles.tile}><Icon name={icon} size={20} /><strong>{value}</strong><small>{label}</small></li>
}

function Rewards({ data, shopName }: { data: Progress; shopName: string | undefined }) {
  const pick = usePickReward()
  const local = data.local
  if (!local) return null
  const ready = local.offers.filter(o => o.state === 'READY').map(o => o.perk)
  const dropped = local.tier < data.tier
  if (!ready.length && !dropped && !local.nextDrop) return null
  return (
    <section className={styles.section}>
      <div>
        <h2>{ready.length ? 'Можно забрать сейчас' : 'Уровень в этой кофейне'}</h2>
        <p className={screen.muted}>{shopName}{ready.length > 0 && '. Одна награда на заказ.'}</p>
      </div>
      {ready.length > 0 && (
        <>
          <ul className={styles.rewards}>
            {ready.map(perk => (
              <li className={styles.reward} key={perk.tier}>
                <RewardPhoto perk={perk} />
                <span className={styles.actionText}>
                  <strong>{perk.title}</strong>
                  <small>{perk.monthly ? 'Обновляется 1-го числа' : 'Подарок, один раз'}{!canOrder(perk) && '. Покажите QR на кассе'}</small>
                </span>
                {canOrder(perk) && (
                  <button type="button" className={`${screen.btn} ${screen.btnPrimary}`} onClick={() => pick(perk)}
                    aria-label={'Забрать: ' + perk.title}>Забрать</button>
                )}
              </li>
            ))}
          </ul>
          <QrButton />
        </>
      )}
      {(dropped || local.nextDrop) && (
        <p className={styles.notice}>
          <Icon name="clock" size={20} />
          <span>
            {dropped && `Здесь вы на уровне ${local.tier}: ${data.tiers[local.tier - 1]?.name}. Получите заказ в этой кофейне, чтобы вернуть свой уровень. `}
            {local.nextDrop && (dropped ? `Следующее снижение ${date(local.nextDrop)}. `
              : `Получите здесь заказ до ${date(local.nextDrop)}, чтобы сохранить уровень в этой кофейне. `)}
            Зёрна не сгорают.
          </span>
        </p>
      )}
    </section>
  )
}

function Path({ data }: { data: Progress }) {
  return (
    <section className={styles.section}>
      <h2>Путь по уровням</h2>
      <ol className={styles.path}>
        {data.tiers.map((tier, i) => {
          const level = i + 1
          const offer = data.local?.offers.find(o => o.perk.tier === level)
          return (
            <li key={tier.name} data-reached={level <= data.tier} data-passed={level < data.tier}
              aria-current={level === data.tier ? 'step' : undefined}>
              <span className={styles.node}>{level < data.tier ? <Icon name="check" size={18} /> : level}</span>
              <div>
                <div className={styles.row}><b>{tier.name}</b><span>{tier.threshold.toLocaleString('ru-RU')}</span></div>
                {offer && (
                  <span className={styles.perk}>
                    <Icon name="gift" size={16} />
                    <span>{offer.perk.title} · {offer.perk.monthly ? 'ежемесячно' : 'один раз'}
                      {offer.state !== 'FUTURE' && <small>{states[offer.state]}</small>}</span>
                  </span>
                )}
                {level === data.tier && <span className={styles.badge}>Вы здесь</span>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const HISTORY_PREVIEW = 3

function History({ data }: { data: Progress }) {
  const [all, setAll] = useState(false)
  const entries = all ? data.history : data.history.slice(0, HISTORY_PREVIEW)
  return (
    <section className={styles.section}>
      <h2>История</h2>
      <div className={styles.history}>
        {!entries.length && <p>Первые начисления появятся здесь.</p>}
        {entries.map(e => (
          <div key={e.reason + ':' + e.source}>
            <span>{reasons[e.reason]}<small>{date(e.earnedAt)}</small></span><b>+{e.points}</b>
          </div>
        ))}
        {!all && data.history.length > HISTORY_PREVIEW && (
          <button type="button" onClick={() => setAll(true)}>Показать всё</button>
        )}
      </div>
    </section>
  )
}

export function RankScreen() {
  const { data, shop, celebrate, closeCelebration, error, reload } = useRank(true)
  return (
    <section className={`${screen.screen} ${styles.screen}`} aria-labelledby="rank-title">
      <header className={styles.header}>
        <Link to="/profile" className={screen.iconButton} aria-label="Назад в профиль"><Icon name="left" /></Link>
        <h1 className={screen.pageTitle} id="rank-title">Мои достижения</h1>
      </header>
      {error && <button type="button" className={`${screen.btn} ${screen.btnSecondary}`} onClick={reload}>Не удалось загрузить. Повторить</button>}
      {!data ? !error && <p role="status">Загружаем…</p> : (
        <>
          <div className={styles.section}>
            <Hero data={data} />
            <ul className={styles.stats}>
              <Stat icon="bag" value={data.orders} label={plural(data.orders, 'заказ', 'заказа', 'заказов')} />
              <Stat icon="pin" value={data.shops} label={plural(data.shops, 'кофейня', 'кофейни', 'кофеен')} />
              <Stat icon="cup" value={data.drinks} label={plural(data.drinks, 'напиток', 'напитка', 'напитков')} />
            </ul>
          </div>
          <Rewards data={data} shopName={shop?.name} />
          <Path data={data} />
          <Extras data={data} reload={reload} />
          <History data={data} />
          {celebrate && <LevelUp data={data} onClose={closeCelebration} />}
        </>
      )}
    </section>
  )
}
