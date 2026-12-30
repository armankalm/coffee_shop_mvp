import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { ApiError } from '../api/client'
import { COFFEE_CATEGORY, getMyBonusCard } from '../api/loyalty'
import { createOrder } from '../api/orders'
import { getProducts, type ProductDto } from '../api/products'
import { countCoffees, freeCoffeeDiscount } from '../bonus/bonus'
import { paidLines, rewardValue, samePerk } from '../bonus/menuGift'
import { DiscountPicker } from '../bonus/DiscountPicker'
import { pickedReward, savePickedReward } from '../bonus/pickedReward'
import { getProgress, type Perk } from '../api/ranks'
import { useCart, type CartLine } from '../cart/CartContext'
import { useUnavailableProducts } from '../cart/useUnavailableProducts'
import { Icon } from '../components'
import { ProductPhoto } from '../components/ProductPhoto'
import { formatMoney, pluralPositions } from '../format'
import { useShop } from '../shop/ShopContext'
import { useToast } from '../toast/ToastContext'
import { isShopOpen, shopStatusLabel } from '../shop/shopStatus'
import { useQuickAdd } from '../menu/useQuickAdd'
import { ShopLine } from './ShopLine'
import styles from './Cream.module.css'

function lineTotal(line: CartLine) {
  return (line.basePrice + line.toppingsPrice) * line.quantity
}

export function CartScreen() {
  const navigate = useNavigate()
  const { shop } = useShop()
  const { lines, updateQuantity, clearShop, removeItem, restoreLines } = useCart()
  const { showToast } = useToast()

  const [sheetOpen, setSheetOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const shopLines = shop ? lines.filter((line) => line.shopId === shop.id) : []
  const { unavailable, recheck } = useUnavailableProducts(
    shop?.id,
    shopLines.map((line) => line.productId),
  )
  // Stopped products stay visible in the cart but are neither counted nor ordered.
  const orderLines = shopLines.filter((line) => !unavailable.has(line.productId))
  const itemCount = orderLines.reduce((sum, line) => sum + line.quantity, 0)
  const fullPrice = orderLines.reduce((sum, line) => sum + lineTotal(line), 0)

  // Free coffees: all that fit are applied until the customer picks another number.
  const [bonus, setBonus] = useState<{ rewards: number; coffeeIds: Set<number> } | null>(null)
  const [chosenFree, setChosenFree] = useState<number | null>(null)
  const [bonusReload, setBonusReload] = useState(0)
  const shopId = shop?.id
  const hasLines = shopLines.length > 0
  const [offers, setOffers] = useState<{ shopId: number; perks: Perk[]; menu: ProductDto[] }>()
  const [chosen, setChosen] = useState<{ shopId: number; perk: Perk }>()
  useEffect(() => {
    if (!shopId || !hasLines) return
    let current = true
    getProgress(shopId).then(async data => {
      if (!current) return
      const perks = data.local?.offers.filter(o => o.state === 'READY' && (o.perk.discountPercent || o.perk.giftKind)).map(o => o.perk) ?? []
      const menu = perks.some(p => p.giftKind) ? await getProducts(shopId) : []
      if (!current) return
      setOffers({ shopId, perks, menu })
      const picked = perks.find(p => p.tier === pickedReward(shopId))
      if (picked) setChosen({ shopId, perk: picked })
    }).catch(() => { if (current) setOffers(undefined) })
    return () => { current = false }
  }, [shopId, hasLines, bonusReload])

  useEffect(() => {
    if (shopId == null || !hasLines) return
    let cancelled = false
    async function load(id: number) {
      const { rewards } = await getMyBonusCard()
      const products = rewards > 0 ? await getProducts(id, COFFEE_CATEGORY) : []
      if (!cancelled) setBonus({ rewards, coffeeIds: new Set(products.map((product) => product.id)) })
    }
    load(shopId).catch(() => {
      // Without the card the order is simply made at full price.
      if (!cancelled) setBonus(null)
    })
    return () => {
      cancelled = true
    }
  }, [shopId, hasLines, bonusReload])

  const coffees = orderLines
    .filter((line) => bonus?.coffeeIds.has(line.productId))
    .map((line) => ({ unitPrice: line.basePrice + line.toppingsPrice, quantity: line.quantity }))
  const maxFree = Math.min(bonus?.rewards ?? 0, countCoffees(coffees))
  const freeCoffees = Math.min(chosenFree ?? maxFree, maxFree)
  const discount = freeCoffeeDiscount(coffees, freeCoffees)
  const subtotal = fullPrice - discount
  const perks = offers && offers.shopId === shopId ? offers.perks : []
  const menu = offers?.menu ?? []
  const paid = paidLines(orderLines, bonus?.coffeeIds, freeCoffees)
  const rankDiscount = perks.find(p => chosen && chosen.shopId === shopId && samePerk(chosen.perk, p)
    && rewardValue(p, subtotal, paid, menu).savings > 0)
  const reward = rankDiscount && rewardValue(rankDiscount, subtotal, paid, menu)
  const savings = reward?.savings ?? 0
  const total = Math.round((subtotal - savings) * 100) / 100

  // Destructive actions are undoable instead of silent (audit K1/K2).
  function handleClear() {
    if (!shop || shopLines.length === 0) return
    const snapshot = shopLines
    clearShop(shop.id)
    showToast({ message: 'Корзина очищена', action: { label: 'Вернуть', onClick: () => restoreLines(snapshot) } })
  }

  function handleDecrease(line: CartLine) {
    if (line.quantity > 1) {
      updateQuantity(line.id, line.quantity - 1)
      return
    }
    handleRemove(line)
  }

  function handleRemove(line: CartLine) {
    removeItem(line.id)
    showToast({
      message: `${line.productName} убран из корзины`,
      action: { label: 'Вернуть', onClick: () => restoreLines([line]) },
    })
  }

  async function handleCheckout() {
    if (!shop || orderLines.length === 0) return

    setIsSubmitting(true)
    setError(null)

    try {
      const order = await createOrder({
        shopId: shop.id,
        items: orderLines.map((line) => ({
          productId: line.productId,
          toppingIds: line.toppingIds,
          quantity: line.quantity,
        })),
        ...(freeCoffees > 0 ? { freeCoffees } : {}),
        ...(rankDiscount ? { rankDiscount } : {}),
      })
      if (rankDiscount) savePickedReward(shop.id)
      clearShop(shop.id)
      navigate(`/order/${order.id}`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось оформить заказ. Попробуйте ещё раз.')
      setBonusReload((value) => value + 1)
      recheck()
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className={`${styles.screen} ${styles.cartScreen}`} aria-labelledby="cart-title">
      <header className={styles.cartHeader}>
        <h1 className={styles.pageTitle} id="cart-title">
          Корзина
        </h1>
        <button
          className={styles.iconButton}
          type="button"
          onClick={handleClear}
          disabled={shopLines.length === 0}
          aria-label="Очистить корзину"
        >
          <Icon name="trash" />
        </button>
      </header>

      {shop ? <ShopLine shop={shop} /> : null}

      {shopLines.length === 0 ? (
        <div className={styles.empty}>
          <img className={styles.emptyBag} src="/menu/takeaway.webp" alt="" />
          <p className={styles.emptyTitle}>Корзина пуста</p>
          <p className={styles.muted}>Загляните в меню — там тепло и пахнет кофе.</p>
          <Link className={`${styles.btn} ${styles.btnPrimary}`} to={shop ? '/catalog' : '/locations'}>
            В меню
          </Link>
        </div>
      ) : (
        <div>
          {shopLines.map((line) => {
            const editHref = `/product/${line.productId}?line=${encodeURIComponent(line.id)}`
            const reason = unavailable.get(line.productId)
            if (reason) {
              return (
                <article className={`${styles.cartLine} ${styles.unavailable}`} key={line.id}>
                  <ProductPhoto className={styles.photo} imagePath={line.imagePath} alt={line.productName} width={72} />
                  <div className={styles.cartLineBody}>
                    <span className={styles.cartLineTitle}>{line.productName}</span>
                    <p className={styles.cartLineToppings}>{line.toppingsLabel || 'Без добавок'}</p>
                    <div className={styles.cartLineFooter}>
                      <span className={styles.soldOut}>{reason}</span>
                      <div className={`${styles.qty} ${styles.qtySoft}`}>
                        <button type="button" aria-label={`Удалить ${line.productName}`} onClick={() => handleRemove(line)}>
                          <Icon name="trash" size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )
            }
            return (
              <article className={styles.cartLine} key={line.id}>
                <Link to={editHref} aria-label={`Изменить ${line.productName}`} tabIndex={-1}>
                  <ProductPhoto className={styles.photo} imagePath={line.imagePath} alt={line.productName} width={72} />
                </Link>
                <div className={styles.cartLineBody}>
                  <Link className={styles.cartLineTitle} to={editHref}>
                    {line.productName} <Icon name="edit" size={15} />
                  </Link>
                  <p className={styles.cartLineToppings}>{line.toppingsLabel || 'Без добавок'}</p>
                  <div className={styles.cartLineFooter}>
                    <b>{formatMoney(lineTotal(line))}</b>
                    <div className={`${styles.qty} ${styles.qtySoft}`} role="group" aria-label={`Количество: ${line.productName}`}>
                      <button
                        type="button"
                        aria-label={line.quantity === 1 ? `Удалить ${line.productName}` : 'Уменьшить количество'}
                        onClick={() => handleDecrease(line)}
                      >
                        <Icon name={line.quantity === 1 ? 'trash' : 'minus'} size={16} />
                      </button>
                      <span key={line.quantity}>{line.quantity}</span>
                      <button
                        type="button"
                        aria-label="Увеличить количество"
                        onClick={() => updateQuantity(line.id, line.quantity + 1)}
                      >
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
          <Link to="/catalog" className={styles.moreItems}>
            <Icon name="plus" size={18} /> Добавить ещё
          </Link>
          {shop && <Pairings key={shop.id} shopId={shop.id} lines={shopLines} />}
          <DiscountPicker subtotal={subtotal} perks={perks} choice={rankDiscount} lines={paid} menu={menu}
            onChange={perk => {
              if (shopId) savePickedReward(shopId, perk?.tier)
              setChosen(perk && shopId ? { shopId, perk } : undefined)
            }} />
          {maxFree > 0 ? (
            <div className={styles.bonusRow}>
              <span>
                Бесплатный кофе по бонусам
                <small>{freeCoffees > 0 ? `Скидка ${formatMoney(discount)}` : 'Сохраним на следующий раз'}</small>
              </span>
              <div className={`${styles.qty} ${styles.qtySoft}`} role="group" aria-label="Сколько кофе получить бесплатно">
                <button
                  type="button"
                  aria-label="Меньше бесплатных"
                  disabled={freeCoffees === 0}
                  onClick={() => setChosenFree(freeCoffees - 1)}
                >
                  <Icon name="minus" size={16} />
                </button>
                <span>{freeCoffees}</span>
                <button
                  type="button"
                  aria-label="Больше бесплатных"
                  disabled={freeCoffees === maxFree}
                  onClick={() => setChosenFree(freeCoffees + 1)}
                >
                  <Icon name="plus" size={16} />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {shopLines.length > 0 ? (
        <div className={styles.checkoutDock} data-toast-lift>
          <div className={styles.summary}>
            <span className={styles.muted}>{pluralPositions(itemCount)}</span>
            <b>{formatMoney(total)}</b>
          </div>
          <button
            className={`${styles.btn} ${styles.btnPrimary} ${styles.btnBlock}`}
            type="button"
            disabled={!shop || orderLines.length === 0}
            onClick={() => {
              recheck()
              setError(null)
              setSheetOpen(true)
            }}
          >
            Оформить заказ
          </button>
        </div>
      ) : null}

      {sheetOpen && shop ? (
        <CheckoutSheet
          onClose={() => setSheetOpen(false)}
          onConfirm={handleCheckout}
          shopName={shop.name}
          shopAddress={shop.address}
          shopOpen={isShopOpen(shop)}
          shopStatus={shopStatusLabel(shop)}
          itemCount={itemCount}
          total={total}
          savings={savings}
          gift={rankDiscount?.giftKind ? reward?.label : undefined}
          error={error}
          isSubmitting={isSubmitting}
        />
      ) : null}
    </section>
  )
}

function Pairings({ shopId, lines }: { shopId: number; lines: CartLine[] }) {
  const [products, setProducts] = useState<ProductDto[]>([])
  const { add } = useQuickAdd()

  useEffect(() => {
    let cancelled = false
    getProducts(shopId).then(items => {
      if (!cancelled) setProducts(items)
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [shopId])

  const inCart = new Set(lines.map(line => line.productId))
  const hasDrink = products.some(p => inCart.has(p.id) && !['FOOD', 'DESSERT', 'DESSERTS'].includes(p.category))
  const categories = hasDrink ? ['FOOD', 'DESSERT', 'DESSERTS'] : [COFFEE_CATEGORY]
  const options = products.filter(p => p.available && !inCart.has(p.id) && categories.includes(p.category)).slice(0, 6)
  if (!options.length) return null

  return (
    <section className={styles.pairings} aria-label="Дополнить заказ">
      <h2 className={styles.sectionTitle}>{hasDrink ? 'К напитку' : 'Добавить кофе'}</h2>
      <div className={styles.rail}>
        {options.map(product => (
          <button key={product.id} type="button" onClick={() => add(product)} aria-label={'Добавить ' + product.name}>
            <ProductPhoto className={styles.photo} imagePath={product.imagePath} name={product.name} width={112} />
            {product.name}
            <span>{formatMoney(product.basePrice)} <Icon name="plus" size={16} /></span>
          </button>
        ))}
      </div>
    </section>
  )
}

type CheckoutSheetProps = {
  onClose: () => void
  onConfirm: () => void
  shopName: string
  shopAddress: string
  shopOpen: boolean
  shopStatus: string
  itemCount: number
  total: number
  savings: number
  gift: string | undefined
  error: string | null
  isSubmitting: boolean
}

function CheckoutSheet({
  onClose,
  onConfirm,
  shopName,
  shopAddress,
  shopOpen,
  shopStatus,
  itemCount,
  total,
  savings,
  gift,
  error,
  isSubmitting,
}: CheckoutSheetProps) {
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
      <div className={styles.dim} onClick={onClose} aria-hidden="true" />
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
        tabIndex={-1}
        ref={sheetRef}
      >
        <div className={styles.grab} aria-hidden="true" />
        <h2 className={styles.sheetTitle} id="checkout-title">
          Оформление
        </h2>

        <Link className={styles.optRow} to="/locations" state={{ from: '/cart' }}>
          <span className={styles.optIcon}>
            <Icon name="pin" />
          </span>
          <span>
            {shopName}
            <small>
              Самовывоз · {shopAddress} · {shopStatus}
            </small>
          </span>
          <Icon name="right" size={16} className={styles.optChevron} />
        </Link>

        <div className={styles.optRow}>
          <span className={styles.optIcon}>
            <Icon name="clock" />
          </span>
          <span>
            Как можно скорее
            <small>Начнём готовить сразу после оформления</small>
          </span>
        </div>

        {!shopOpen ? (
          <p className={`${styles.alert} ${styles.sheetAlert}`} role="alert">
            <Icon name="alert" size={16} />
            Кофейня сейчас закрыта и не принимает заказы. Корзина сохранится.
          </p>
        ) : null}

        {error ? (
          <p className={`${styles.alert} ${styles.sheetAlert}`} role="alert">
            <Icon name="alert" size={16} />
            {error}
          </p>
        ) : null}

        <div className={styles.sheetActions}>
          {savings > 0 && <span className={styles.muted}>{gift ? 'В подарок × 1 · ' + gift : 'Скидка за уровень'} · −{formatMoney(savings)}</span>}
          <div className={styles.summary}>
            <span className={styles.muted}>{pluralPositions(itemCount)}</span>
            <b>{formatMoney(total)}</b>
          </div>
          <button className={styles.cta} type="button" onClick={onConfirm} disabled={isSubmitting || !shopOpen || itemCount === 0}>
            <span>{isSubmitting ? 'Оформляем…' : shopOpen ? 'Подтвердить заказ' : 'Кофейня закрыта'}</span>
            <span>{formatMoney(total)}</span>
          </button>
          <button className={`${styles.btn} ${styles.btnGhost}`} type="button" onClick={onClose}>
            Вернуться к корзине
          </button>
        </div>
      </div>
    </>
  )
}
