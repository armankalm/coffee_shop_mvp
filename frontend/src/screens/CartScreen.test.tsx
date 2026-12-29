// @vitest-environment jsdom

import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CartProvider } from '../cart/CartContext'
import { ShopProvider } from '../shop/ShopContext'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, waitFor } from '../testUtils/dom'
import { CartScreen } from './CartScreen'

const mockOrdersApi = vi.hoisted(() => ({
  createOrder: vi.fn(),
}))

vi.mock('../api/orders', () => mockOrdersApi)

const mockShopsApi = vi.hoisted(() => ({ getShopById: vi.fn() }))
vi.mock('../api/shops', () => mockShopsApi)

const mockBonus = vi.hoisted(() => ({ rewards: 0 }))
vi.mock('../api/loyalty', () => ({
  COFFEE_CATEGORY: 'COFFEE',
  getMyBonusCard: () => Promise.resolve({ code: '1', goal: 7, progress: 0, rewards: mockBonus.rewards, pending: 0 }),
}))
vi.mock('../api/products', () => ({ getProducts: () => Promise.resolve([{ id: 10 }]) }))

function readStoredCart() {
  return JSON.parse(localStorage.getItem('drinkit.cart') ?? '[]') as Array<{ shopId: number; productId: number }>
}

describe('CartScreen', () => {
  beforeEach(() => {
    localStorage.clear()
    mockBonus.rewards = 0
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
