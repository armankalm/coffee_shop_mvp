// @vitest-environment jsdom
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ProductDto } from '../api/products'
import { CartProvider } from '../cart/CartContext'
import { cleanupDocument, clickElement, renderIntoDocument, waitFor } from '../testUtils/dom'
import { CatalogScreen } from './CatalogScreen'
import { HomeScreen } from './HomeScreen'

const product = (id: number, name: string, available: boolean, shopId = 1): ProductDto => ({
  id, name, available, shopId, category: 'COFFEE', categoryNameRu: 'Кофе', basePrice: 800,
  imagePath: null, description: null, availableToppings: [],
})
const mocks = vi.hoisted(() => ({ menu: [] as unknown[], favorites: [] as unknown[], shop: { id: 1, name: 'Shop', status: 'OPEN' } }))

vi.mock('../api/products', () => ({ getProducts: () => Promise.resolve(mocks.menu) }))
const getUserOrders = vi.fn().mockResolvedValue([])
const getProgress = vi.fn().mockResolvedValue({
  userId: 1, tier: 1, points: 0, tiers: [{ name: 'Зёрнышко', threshold: 0 }, { name: 'Любитель кофе', threshold: 100 }],
})
vi.mock('../api/orders', () => ({ getUserOrders: () => getUserOrders() }))
vi.mock('../api/ranks', () => ({ getProgress: () => getProgress() }))
vi.mock('../api/user', () => ({ getCurrentUser: () => Promise.resolve(null) }))
vi.mock('../bonus/BonusCard', () => ({ BonusCard: () => null }))
vi.mock('./ShopLine', () => ({ ShopLine: () => null }))
const selectShop = vi.fn()
const getShopById = vi.fn()
vi.mock('../api/shops', () => ({ getShopById: (id: number) => getShopById(id) }))
vi.mock('../shop/ShopContext', () => ({ useShop: () => ({ shop: mocks.shop, selectShop }) }))
vi.mock('../favorites/FavoritesContext', () => ({
  useFavorites: () => ({ favoriteProducts: mocks.favorites, favoriteProductIds: [] }),
}))

describe('Home and catalog', () => {
  afterEach(cleanupDocument)

  it('shows the rank above active orders even for a new customer without perks', async () => {
    getUserOrders.mockResolvedValueOnce([{ id: 12, status: 'NEW', items: [], shopName: 'Зебра' }])
    const { container } = await renderIntoDocument(<MemoryRouter><CartProvider><HomeScreen /></CartProvider></MemoryRouter>)
    const rank = container.querySelector('a[href="/profile/rank"]')!
    expect(rank.textContent).toContain('Мой рейтинг')
    expect(rank.textContent).toContain('Зёрнышко')
    expect(rank.textContent).toContain('0 из 100 зёрен')
    expect(rank.nextElementSibling?.textContent).toContain('Заказ принят')
  })

  it('allows retrying the rank request from the home screen', async () => {
    getProgress.mockRejectedValueOnce(new Error('offline'))
    const { container } = await renderIntoDocument(<MemoryRouter><CartProvider><HomeScreen /></CartProvider></MemoryRouter>)
    const retry = [...container.querySelectorAll('button')].find(b => b.textContent.includes('загрузить рейтинг'))
    await clickElement(retry!)
    expect(container.textContent).toContain('Мой рейтинг')
  })

  it('switches shops and opens the favorite only after confirmation', async () => {
    mocks.favorites = [product(3, 'Эспрессо', true, 2)]
    mocks.menu = []
    const zebra = { id: 2, name: 'Зебра', city: { name: 'Алматы' }, address: 'Абая, 5', status: 'OPEN' }
    getShopById.mockResolvedValue(zebra)
    const { container } = await renderIntoDocument(
      <MemoryRouter><CartProvider><Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/product/3" element={<p>Страница товара</p>} />
      </Routes></CartProvider></MemoryRouter>,
    )
    const tile = container.querySelector('[aria-haspopup="dialog"]')!
    await clickElement(tile)
    expect(getShopById).toHaveBeenCalledWith(2)
    await waitFor(() => expect(container.textContent).toContain('Эспрессо из кофейни «Зебра»'))
    expect(container.textContent).toContain('Хотите заказать оттуда?')
    await clickElement(container.querySelector('[role="dialog"] button:last-child')!)
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(selectShop).not.toHaveBeenCalled()
    await clickElement(tile)
    await waitFor(() => expect(container.textContent).toContain('Да, перейти к заказу'))
    await clickElement(container.querySelector('[role="dialog"] button')!)
    expect(selectShop).toHaveBeenCalledWith(zebra)
    expect(container.textContent).toContain('Страница товара')
  })

  it('stay in favorites with a badge, without the add button, after the available ones', async () => {
    // Favorites were loaded before the espresso was stopped: the menu knows better.
    mocks.favorites = [product(3, 'Чужой', true, 2), product(1, 'Эспрессо', true), product(2, 'Латте', true)]
    mocks.menu = [product(1, 'Эспрессо', false), product(2, 'Латте', true)]
    const { container } = await renderIntoDocument(<MemoryRouter><CartProvider><HomeScreen /></CartProvider></MemoryRouter>)

    await waitFor(() => expect(container.textContent).toContain('Закончилось'))
    expect([...container.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Латте', 'Эспрессо', 'Чужой'])
    expect(container.textContent).toContain('Из другой кофейни')
    expect(container.querySelectorAll('button[aria-label^="Добавить"]')).toHaveLength(1)
  })

  it('stay in the menu with a badge', async () => {
    mocks.menu = [product(1, 'Эспрессо', false), product(2, 'Латте', true)]
    const { container } = await renderIntoDocument(<MemoryRouter><CartProvider><CatalogScreen /></CartProvider></MemoryRouter>)

    await waitFor(() => expect(container.querySelectorAll('article')).toHaveLength(2))
    const [first, second] = container.querySelectorAll('article')
    expect(first!.textContent).toContain('Латте')
    expect(second!.textContent).toContain('Закончилось')
    expect(second!.querySelector('button')).toBeNull()
  })
})
