// @vitest-environment jsdom

import { MemoryRouter } from 'react-router-dom'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CartProvider } from '../cart/CartContext'
import { ShopProvider } from '../shop/ShopContext'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, waitFor } from '../testUtils/dom'
import { CartScreen } from './CartScreen'

const mockOrdersApi = vi.hoisted(() => ({
  createOrder: vi.fn(),
}))

vi.mock('../api/orders', () => mockOrdersApi)
const ranks = vi.hoisted(() => ({ getProgress: vi.fn() }))
vi.mock('../api/ranks', () => ranks)

const mockShopsApi = vi.hoisted(() => ({ getShopById: vi.fn() }))
vi.mock('../api/shops', () => mockShopsApi)

const mockBonus = vi.hoisted(() => ({ rewards: 0 }))
vi.mock('../api/loyalty', () => ({
  COFFEE_CATEGORY: 'COFFEE',
  getMyBonusCard: () => Promise.resolve({ code: '1', goal: 7, progress: 0, rewards: mockBonus.rewards, pending: 0 }),
}))
const mockProducts = vi.hoisted(() => ({ menu: [10], stopped: [] as number[], byId: {} as Record<number, { shopId: number }> }))
vi.mock('../api/products', () => ({
  getProducts: () => Promise.resolve(mockProducts.menu.map((id) => ({ id, available: !mockProducts.stopped.includes(id) }))),
  getProductById: (id: number) => (mockProducts.byId[id] ? Promise.resolve(mockProducts.byId[id]) : Promise.reject(new Error('404'))),
}))

function readStoredCart() {
  return JSON.parse(localStorage.getItem('drinkit.cart') ?? '[]') as Array<{ shopId: number; productId: number }>
}

describe('CartScreen', () => {
  beforeEach(() => {
    localStorage.clear()
    mockBonus.rewards = 0
    ranks.getProgress.mockResolvedValue({ local: null })
    mockProducts.menu = [10]
    mockProducts.stopped = []
    mockProducts.byId = {}
    mockShopsApi.getShopById.mockReset()
    mockShopsApi.getShopById.mockRejectedValue(new Error('offline'))
    mockOrdersApi.createOrder.mockReset()
    mockOrdersApi.createOrder.mockResolvedValue({ id: 500 })
    localStorage.setItem(
      'drinkit.shop',
      JSON.stringify({
        id: 1,
        name: 'Mega Park',
        city: { id: 1, name: 'Almaty', region: 'Almaty' },
        address: 'Abylai 1',
        status: 'ACTIVE',
        statusNameRu: 'Open',
      }),
    )
    localStorage.setItem(
      'drinkit.cart',
      JSON.stringify([
        {
          id: '1:10:',
          shopId: 1,
          productId: 10,
          productName: 'Current shop latte',
          imagePath: null,
          basePrice: 2600,
          toppingIds: [],
          toppingsLabel: '',
          toppingsPrice: 0,
          quantity: 1,
        },
        {
          id: '2:11:',
          shopId: 2,
          productId: 11,
          productName: 'Other shop flat white',
          imagePath: null,
          basePrice: 1800,
          toppingIds: [],
          toppingsLabel: '',
          toppingsPrice: 0,
          quantity: 1,
        },
      ]),
    )
  })

  afterEach(async () => {
    await cleanupDocument()
  })

  it('applies the selected shop discount only after choosing it', async () => {
    const perk = { tier: 3, title: 'Скидка 7%', monthly: true, discountPercent: 7 }
    ranks.getProgress.mockResolvedValue({ local: { offers: [{ perk, state: 'READY' }] } })
    const { container } = await renderIntoDocument(
      <MemoryRouter><ShopProvider><CartProvider><CartScreen /></CartProvider></ShopProvider></MemoryRouter>,
    )
    const select = container.querySelector('select')!
    expect(select.value).toBe('')
    await act(async () => {
      select.value = '3'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await clickElement(findButton('Оформить заказ'))
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('−182 ₸')
    expect(findButton('Подтвердить заказ').textContent?.replace(/\s/g, '')).toContain('2418₸')
    await clickElement(findButton('Подтвердить заказ'))
    expect(mockOrdersApi.createOrder).toHaveBeenCalledWith(expect.objectContaining({ rankDiscount: perk }))
  })

  it('applies the reward picked on the rank page and forgets it after the order', async () => {
    const perk = { tier: 3, title: 'Скидка 7%', monthly: true, discountPercent: 7 }
    ranks.getProgress.mockResolvedValue({ local: { offers: [{ perk, state: 'READY' }] } })
    sessionStorage.setItem('coffee.reward.1', '3')
    const { container } = await renderIntoDocument(
      <MemoryRouter><ShopProvider><CartProvider><CartScreen /></CartProvider></ShopProvider></MemoryRouter>,
    )
    expect(container.querySelector('select')!.value).toBe('3')
    await clickElement(findButton('Оформить заказ'))
    await clickElement(findButton('Подтвердить заказ'))
    expect(mockOrdersApi.createOrder).toHaveBeenLastCalledWith(expect.objectContaining({ rankDiscount: perk }))
    expect(sessionStorage.getItem('coffee.reward.1')).toBeNull()
  })

  it('renders and submits only the selected shop cart lines', async () => {
    const { container } = await renderIntoDocument(
      <MemoryRouter>
        <ShopProvider>
          <CartProvider>
            <CartScreen />
          </CartProvider>
        </ShopProvider>
      </MemoryRouter>,
    )

    expect(container.textContent).toContain('Current shop latte')
    expect(container.textContent).not.toContain('Other shop flat white')

    const payButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Оформить заказ'),
    )
    expect(payButton).not.toBeUndefined()
    await clickElement(payButton!)

    // Checkout opens a bottom sheet; the order is created only after confirming there.
    expect(mockOrdersApi.createOrder).not.toHaveBeenCalled()
    const confirmButton = Array.from(container.querySelectorAll('[role="dialog"] button')).find((button) =>
      button.textContent?.includes('Подтвердить заказ'),
    )
    expect(confirmButton).not.toBeUndefined()
    await clickElement(confirmButton!)

    await waitFor(() => {
      expect(mockOrdersApi.createOrder).toHaveBeenCalledWith({
        shopId: 1,
        items: [{ productId: 10, toppingIds: [], quantity: 1 }],
      })
    })

    await waitFor(() => {
      expect(readStoredCart()).toEqual([
        expect.objectContaining({
          shopId: 2,
          productId: 11,
        }),
      ])
    })
  })

  it('offers the earned free coffee and sends it with the order', async () => {
    mockBonus.rewards = 2
    const { container } = await renderIntoDocument(
      <MemoryRouter>
        <ShopProvider>
          <CartProvider>
            <CartScreen />
          </CartProvider>
        </ShopProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(container.textContent).toContain('Бесплатный кофе по бонусам'))
    // One coffee in the cart, so only one of the two rewards is used.
    expect(container.querySelector('[data-toast-lift]')!.textContent).toContain('0 ₸')

    await clickElement(findButton('Оформить заказ'))
    await clickElement(findButton('Подтвердить заказ'))
    await waitFor(() =>
      expect(mockOrdersApi.createOrder).toHaveBeenCalledWith(expect.objectContaining({ freeCoffees: 1 })),
    )
  })

  it('greys out stopped and foreign products and orders only the rest', async () => {
    const [latte] = JSON.parse(localStorage.getItem('drinkit.cart')!) as Array<Record<string, unknown>>
    localStorage.setItem(
      'drinkit.cart',
      JSON.stringify([
        latte,
        { ...latte, id: '1:12:', productId: 12, productName: 'Stopped espresso' },
        { ...latte, id: '1:13:', productId: 13, productName: 'Foreign espresso' },
      ]),
    )
    mockProducts.menu = [10, 12]
    mockProducts.stopped = [12]
    mockProducts.byId = { 12: { shopId: 1 }, 13: { shopId: 2 } }
    const { container } = await renderIntoDocument(
      <MemoryRouter>
        <ShopProvider>
          <CartProvider>
            <CartScreen />
          </CartProvider>
        </ShopProvider>
      </MemoryRouter>,
    )
    const line = (name: string) => [...container.querySelectorAll('article')].find((a) => a.textContent?.includes(name))!
    await waitFor(() => expect(line('Stopped espresso').textContent).toContain('Закончилось'))
    expect(line('Foreign espresso').textContent).toContain('Из другой кофейни')
    expect(line('Current shop latte').textContent).not.toContain('Закончилось')
    expect(container.querySelector('[data-toast-lift]')!.textContent).toContain('1 позиция')

    await clickElement(findButton('Оформить заказ'))
    await clickElement(findButton('Подтвердить заказ'))
    await waitFor(() =>
      expect(mockOrdersApi.createOrder).toHaveBeenCalledWith({
        shopId: 1,
        items: [{ productId: 10, toppingIds: [], quantity: 1 }],
      }),
    )
  })

  it('cannot check out when everything has run out', async () => {
    mockProducts.menu = []
    const { container } = await renderIntoDocument(
      <MemoryRouter>
        <ShopProvider>
          <CartProvider>
            <CartScreen />
          </CartProvider>
        </ShopProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(container.textContent).toContain('Закончилось'))
    expect((findButton('Оформить заказ') as HTMLButtonElement).disabled).toBe(true)
  })

  it('does not let a guest order once the shop has closed', async () => {
    const stored = JSON.parse(localStorage.getItem('drinkit.shop')!) as object
    mockShopsApi.getShopById.mockResolvedValue({
      ...stored,
      status: 'OPEN',
      opensAt: '08:00',
      closesAt: '22:00',
      openNow: false,
    })
    const { container } = await renderIntoDocument(
      <MemoryRouter>
        <ShopProvider>
          <CartProvider>
            <CartScreen />
          </CartProvider>
        </ShopProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(container.textContent).toContain('Закрыто до 08:00'))

    await clickElement(findButton('Оформить заказ'))
    expect((findButton('Кофейня закрыта') as HTMLButtonElement).disabled).toBe(true)
    expect(mockOrdersApi.createOrder).not.toHaveBeenCalled()
  })

  it('clears only the selected shop cart lines from the trash button', async () => {
    const { container } = await renderIntoDocument(
      <MemoryRouter>
        <ShopProvider>
          <CartProvider>
            <CartScreen />
          </CartProvider>
        </ShopProvider>
      </MemoryRouter>,
    )

    const trashButton = container.querySelector('header button')
    expect(trashButton).not.toBeNull()
    await clickElement(trashButton!)

    await waitFor(() => {
      expect(readStoredCart()).toEqual([
        expect.objectContaining({
          shopId: 2,
          productId: 11,
        }),
      ])
    })
  })
})
