import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { ApiError } from '../api/client'
import type { ProductDto } from '../api/products'
import { getProductById } from '../api/products'
import { getProgress, type Perk } from '../api/ranks'
import { useCart } from '../cart/CartContext'
import { Icon, Skeleton, SkeletonStatus } from '../components'
import { ProductPhoto } from '../components/ProductPhoto'
import { useFavorites } from '../favorites/FavoritesContext'
import { formatMoney } from '../format'
import { groupToppings, orderableToppings, toggleTopping } from '../menu/toppingGroups'
import { useShop } from '../shop/ShopContext'
import { useToast } from '../toast/ToastContext'
import { ToppingPicker } from './ToppingPicker'
import styles from './Cream.module.css'

type LoadState =
  | { status: 'loading'; productId: string | undefined }
  | { status: 'error'; productId: string | undefined; message: string }
  | { status: 'ready'; productId: string; product: ProductDto }

type Selection = { productId: string | undefined; ids: number[]; hint: string | null }

export function ProductScreen() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { addItem, replaceItem, updateQuantity, lines } = useCart()
  const [searchParams] = useSearchParams()
  // Opened from the cart (?line=<cart line id>): edit that line instead of adding a new one.
  const editingLine = lines.find((line) => line.id === searchParams.get('line') && String(line.productId) === productId)
  const { isFavorite, toggleFavorite } = useFavorites()
  const { shop } = useShop()
  const { showToast } = useToast()

  const [state, setState] = useState<LoadState>(() => ({ status: 'loading', productId }))
  const [selection, setSelection] = useState<Selection>(() => ({
    productId,
    ids: editingLine?.toppingIds ?? [],
    hint: null,
  }))
  const [quantity, setQuantity] = useState({ productId, value: 1 })

  const selectedIds = useMemo(
    () => (selection.productId === productId ? selection.ids : []),
    [productId, selection.ids, selection.productId],
  )
  const hint = selection.productId === productId ? selection.hint : null
  const count = quantity.productId === productId ? quantity.value : 1

  useEffect(() => {
    if (!productId) return
    let cancelled = false
    const requestedProductId = productId

    getProductById(Number(requestedProductId))
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', productId: requestedProductId, product: data })
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            status: 'error',
            productId: requestedProductId,
            message: err instanceof ApiError ? err.message : 'Не удалось загрузить товар.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [productId])

  const product = state.status === 'ready' && state.productId === productId ? state.product : null
  const [rewards, setRewards] = useState<{ shop: number; gifts: Perk[] }>()
  const shopId = shop?.id
  useEffect(() => {
    if (!shopId) return
    let current = true
    getProgress(shopId).then(data => {
      if (current) setRewards({ shop: shopId, gifts: data.local?.offers
        .filter(o => o.state === 'READY' && o.perk.giftKind).map(o => o.perk) ?? [] })
    }).catch(() => undefined)
    return () => { current = false }
  }, [shopId])

  const validSelectedIds = useMemo(() => {
    if (!product) return []
    const available = new Set(orderableToppings(product).map((topping) => topping.id))
    return selectedIds.filter((id) => available.has(id))
  }, [product, selectedIds])

  const toppingsPrice = useMemo(() => {
    if (!product) return 0
    const ids = new Set(validSelectedIds)
    return product.availableToppings.filter((topping) => ids.has(topping.id)).reduce((sum, t) => sum + t.price, 0)
  }, [product, validSelectedIds])

  const groups = useMemo(() => (product ? groupToppings(product.availableToppings) : []), [product])

  function goBack() {
    if (editingLine) {
      navigate('/cart')
    } else if (location.key !== 'default') {
      navigate(-1)
    } else {
      navigate('/catalog')
    }
  }

  if (state.status === 'loading' || state.productId !== productId) {
    return (
      <section className={styles.screen}>
        <SkeletonStatus label="Загружаем товар…">
          <Skeleton height={300} radius={28} />
          <Skeleton width="60%" height={30} />
          <Skeleton width="90%" height={14} />
          <Skeleton width="70%" height={14} />
          <Skeleton width={160} height={40} radius={999} />
        </SkeletonStatus>
      </section>
    )
  }

  if (state.status === 'error' || !product) {
    return (
      <section className={styles.screen}>
        <p className={styles.alert} role="alert">
          <Icon name="alert" size={16} />
          {state.status === 'error' ? state.message : 'Товар не найден.'}
        </p>
        <Link className={styles.textLink} to="/catalog">
          Вернуться в меню
        </Link>
      </section>
    )
  }

  const unitPrice = product.basePrice + toppingsPrice
  const totalPrice = unitPrice * (editingLine ? editingLine.quantity : count)
  const favorite = isFavorite(product.id)
  const otherShop = shop != null && product.shopId != null && product.shopId !== shop.id
  const orderable = product.available && !otherShop
  const gifts = orderable && rewards?.shop === shopId ? rewards?.gifts ?? [] : []
  const giftToppings = product.availableToppings.filter(t => t.available !== false && t.price > 0 &&
    gifts.some(p => p.giftKind === 'ANY_TOPPING' || (p.giftKind === 'TOPPING' && p.giftId === t.id)))
  const selectedGift = giftToppings.filter(t => validSelectedIds.includes(t.id)).sort((a,b) => b.price - a.price)[0]
  const productGift = gifts.some(p => p.giftKind === 'PRODUCT' && p.giftId === product.id)

  function handleToggle(toppingId: number) {
    if (!product) return
    const result = toggleTopping(product.availableToppings, validSelectedIds, toppingId)
    const added = product.availableToppings.find((topping) => topping.id === toppingId)
    setSelection({
      productId,
      ids: result.ids,
      hint: result.replaced.length > 0 && added ? `${added.name} заменило: ${result.replaced.join(', ')}` : null,
    })
  }

  function handleAddToCart() {
    if (!product || !orderable) return
    if (editingLine) {
      replaceItem(editingLine.id, product, validSelectedIds)
      navigate('/cart')
      return
    }
    if (!shop) {
      navigate('/locations')
      return
    }
    const lineId = `${shop.id}:${product.id}:${[...validSelectedIds].sort((a, b) => a - b).join(',')}`
    const before = lines.find((line) => line.id === lineId)?.quantity ?? 0
    addItem(product, validSelectedIds, count, shop.id)
    // Stay in the menu (audit P1): back to where the guest came from, with an undo toast.
    showToast({
      message: count > 1 ? `${product.name} × ${count} — в корзине` : `${product.name} — в корзине`,
      action: { label: 'Отменить', onClick: () => updateQuantity(lineId, before) },
    })
    goBack()
  }

  return (
    <section className={styles.productScreen} aria-labelledby="product-title">
      <div className={`${styles.hero} ${product.available ? '' : styles.heroSoldOut}`}>
        <ProductPhoto imagePath={product.imagePath} alt={product.name} className={styles.heroPhoto} />
        <div className={styles.heroControls}>
          <button className={styles.iconButton} type="button" aria-label="Назад" onClick={goBack}>
            <Icon name="left" />
          </button>
          <button
            aria-label={favorite ? 'Убрать из избранного' : 'Добавить в избранное'}
            aria-pressed={favorite}
            className={styles.iconButton}
            onClick={() => toggleFavorite(product)}
            type="button"
          >
            <Icon name="heart" />
          </button>
        </div>
      </div>

      <div className={styles.productBody}>
        <h1 className={styles.productTitle} id="product-title">
          {product.name}
        </h1>
        <p className={styles.productMeta}>
          <span>{product.categoryNameRu}</span>
          <span>·</span>
          <span>{formatMoney(product.basePrice)}</span>
          {!product.available ? (
            <>
              <span aria-hidden="true">·</span>
              <span className={styles.soldOut}>Закончилось</span>
            </>
          ) : null}
        </p>
        {product.description ? <p className={styles.productDesc}>{product.description}</p> : null}
        {productGift && <p className={styles.freeNote}>Можно получить одну порцию в подарок. Выберите награду в корзине. Добавки оплачиваются отдельно.</p>}

        <ToppingPicker
          key={product.id}
          groups={groups}
          selected={validSelectedIds}
          giftIds={giftToppings.map(t => t.id)}
          onToggle={handleToggle}
          onClear={() => setSelection({ productId, ids: [], hint: null })}
          hint={hint}
        />

        {selectedGift && <p className={styles.freeNote}>
          {selectedGift.name} · −{formatMoney(selectedGift.price)} за одну добавку при выборе награды в корзине.
        </p>}
        <div className={styles.buyBar}>
          {!editingLine && orderable ? (
            <div className={`${styles.qty} ${styles.qtySoft}`} role="group" aria-label="Количество">
              <button
                type="button"
                aria-label="Меньше"
                disabled={count <= 1}
                onClick={() => setQuantity({ productId, value: Math.max(1, count - 1) })}
              >
                <Icon name="minus" size={16} />
              </button>
              <span aria-live="polite" key={count}>{count}</span>
              <button type="button" aria-label="Больше" onClick={() => setQuantity({ productId, value: count + 1 })}>
                <Icon name="plus" size={16} />
              </button>
            </div>
          ) : null}

          <button
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={handleAddToCart}
            type="button"
            disabled={!orderable}
          >
            {!product.available ? 'Закончилось' : otherShop ? 'Из другой кофейни' : editingLine ? 'Сохранить' : 'В корзину'}
            <b key={totalPrice} aria-live="polite">{formatMoney(totalPrice)}</b>
          </button>
        </div>
      </div>
    </section>
  )
}
