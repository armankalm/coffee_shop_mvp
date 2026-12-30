// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ProductDto } from '../api/products'
import { CartProvider } from '../cart/CartContext'
import { cleanupDocument, renderIntoDocument, waitFor } from '../testUtils/dom'
import { CatalogScreen } from './CatalogScreen'
import { HomeScreen } from './HomeScreen'

const product = (id: number, name: string, available: boolean, shopId = 1): ProductDto => ({
  id, name, available, shopId, category: 'COFFEE', categoryNameRu: 'Кофе', basePrice: 800,
  imagePath: null, description: null, availableToppings: [],
})
const mocks = vi.hoisted(() => ({ menu: [] as unknown[], favorites: [] as unknown[], shop: { id: 1, name: 'Shop', status: 'OPEN' } }))

vi.mock('../api/products', () => ({ getProducts: () => Promise.resolve(mocks.menu) }))
vi.mock('../api/orders', () => ({ getUserOrders: () => Promise.resolve([]) }))
vi.mock('../api/user', () => ({ getCurrentUser: () => Promise.resolve(null) }))
vi.mock('../bonus/BonusCard', () => ({ BonusCard: () => null }))
vi.mock('./ShopLine', () => ({ ShopLine: () => null }))
vi.mock('../shop/ShopContext', () => ({ useShop: () => ({ shop: mocks.shop }) }))
vi.mock('../favorites/FavoritesContext', () => ({
  useFavorites: () => ({ favoriteProducts: mocks.favorites, favoriteProductIds: [] }),
}))

describe('sold out products', () => {
  afterEach(cleanupDocument)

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
