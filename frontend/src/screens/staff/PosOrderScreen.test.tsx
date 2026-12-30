// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'

import type { ProductDto } from '../../api/products'
import type { CoffeeShopDto } from '../../api/shops'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, typeInto, waitFor } from '../../testUtils/dom'
import { PosOrderScreen } from './PosOrderScreen'

const mockStaff = vi.hoisted(() => ({
  shops: [] as CoffeeShopDto[],
  selectedShopId: 5 as number | null,
  selectShop: vi.fn(),
  loading: false,
  error: null as string | null,
}))

const mockApi = vi.hoisted(() => ({
  getProducts: vi.fn(),
  createOrder: vi.fn(),
  scanBonusCard: vi.fn(),
  guestPerks: vi.fn().mockResolvedValue([]),
}))

vi.mock('../../api/ranks', () => ({ guestPerks: mockApi.guestPerks }))

vi.mock('../../api/loyalty', () => ({
  COFFEE_CATEGORY: 'COFFEE',
  scanBonusCard: mockApi.scanBonusCard,
}))

vi.mock('../../staff/useStaffShops', () => ({
  useStaffShops: () => mockStaff,
}))

vi.mock('../../api/products', () => ({
  getProducts: mockApi.getProducts,
}))

vi.mock('../../api/orders', () => ({
  createOrder: mockApi.createOrder,
}))

vi.mock('react-router-dom', () => ({
  Link: ({ children }: { children: unknown }) => <span>{children as never}</span>,
}))

const products: ProductDto[] = [
  {
    id: 11,
    name: 'Латте',
    category: 'COFFEE',
    categoryNameRu: 'Кофе',
    basePrice: 1500,
    available: true,
    imagePath: null,
    description: null,
    availableToppings: [],
  },
  {
    id: 22,
    name: 'Круассан',
    category: 'bakery',
    categoryNameRu: 'Выпечка',
    basePrice: 900,
    available: true,
    imagePath: null,
    description: null,
    availableToppings: [],
  },
]

describe('PosOrderScreen', () => {
  beforeEach(() => {
    mockStaff.shops = [
      {
        id: 5,
        name: 'Mega Park',
        address: 'ул.',
        status: 'OPEN',
        statusNameRu: 'Открыто',
        city: { id: 1, name: 'Алматы', region: 'Алматы' },
      },
    ]
    mockStaff.selectedShopId = 5
    mockApi.getProducts.mockResolvedValue(products)
    mockApi.createOrder.mockResolvedValue({ id: 777, dailyNumber: 7 })
  })

  afterEach(async () => {
    await cleanupDocument()
    vi.clearAllMocks()
  })

  it('creates an order with the guest name and selected items', async () => {
    const { container } = await renderIntoDocument(<PosOrderScreen />)

    await waitFor(() => {
      if (!container.textContent?.includes('Латте')) throw new Error('menu not loaded')
    })

    const increase = container.querySelector('button[aria-label="Добавить Латте"]')
    if (!increase) throw new Error('increase button missing')
    await clickElement(increase)
    await clickElement(increase)

    const submit = [...container.querySelectorAll('button')].find((node) =>
      node.textContent?.includes('Создать заказ'),
    )
    if (!submit) throw new Error('submit button missing')
    await clickElement(submit)

    await waitFor(() => {
      if (!mockApi.createOrder.mock.calls.length) throw new Error('not submitted')
    })

    expect(mockApi.createOrder).toHaveBeenCalledWith({
      shopId: 5,
      atCounter: true,
      items: [{ productId: 11, toppingIds: [], quantity: 2 }],
    })
  })

  it('adds a gift topping to just one cup and redeems it through the order', async () => {
    const perk = { tier: 2, title: 'Сироп', monthly: false, giftKind: 'TOPPING', giftId: 9 }
    mockApi.guestPerks.mockResolvedValueOnce([perk])
    mockApi.scanBonusCard.mockResolvedValue({ customerName: 'Айгерим', goal: 7, progress: 2, rewards: 0 })
    mockApi.getProducts.mockResolvedValueOnce([{ ...products[0], availableToppings: [{ id: 9, price: 150, name: 'Сироп' }] }])
    const { container } = await renderIntoDocument(<PosOrderScreen />)
    await typeInto(container.querySelector<HTMLInputElement>('[aria-label="Номер бонусной карты"]')!, '0123456789')
    await clickElement(findButton('Найти'))
    await clickElement(container.querySelector('[aria-label="Добавить Латте"]')!)
    await clickElement(container.querySelector('[aria-label="Добавить Латте"]')!)
    expect(container.textContent).not.toContain('Выдать · Сироп')
    const selects = container.querySelectorAll<HTMLSelectElement>('[aria-label="Подарки за уровень"] select')
    for (const [index, value] of ['11:9', '2'].entries()) {
      await act(async () => {
        selects[index]!.value = value
        selects[index]!.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    expect(container.querySelector('footer')!.textContent!.replace(/\s/g, '')).toContain('3000₸')
    await clickElement(findButton('Создать заказ'))
    expect(mockApi.createOrder).toHaveBeenCalledWith(expect.objectContaining({
      rankDiscount: perk,
      items: [{ productId: 11, quantity: 1, toppingIds: [9] }, { productId: 11, quantity: 1, toppingIds: [] }],
    }))
  })

  it('applies a guest discount only to the remainder after free coffee', async () => {
    const perk = { tier: 2, title: 'Скидка 10%', monthly: false, discountPercent: 10 }
    mockApi.guestPerks.mockResolvedValueOnce([perk])
    mockApi.scanBonusCard.mockResolvedValue({ customerName: 'Айгерим', goal: 7, progress: 2, rewards: 1 })
    const { container } = await renderIntoDocument(<PosOrderScreen />)
    await typeInto(container.querySelector<HTMLInputElement>('[aria-label="Номер бонусной карты"]')!, '0123456789')
    await clickElement(findButton('Найти'))
    await clickElement(container.querySelector('[aria-label="Добавить Круассан"]')!)
    await clickElement(container.querySelector('[aria-label="Добавить Латте"]')!)
    await clickElement(container.querySelector('[aria-label="Добавить Латте"]')!)
    await clickElement(container.querySelector('[aria-label="Больше бесплатных"]')!)
    const select = container.querySelector<HTMLSelectElement>('[aria-label="Подарки за уровень"] select')!
    await act(async () => {
      select.value = '2'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelector('footer')!.textContent!.replace(/\s/g, '')).toContain('2160₸')
    await clickElement(findButton('Создать заказ'))
    expect(mockApi.createOrder).toHaveBeenCalledWith(expect.objectContaining({ rankDiscount: perk, freeCoffees: 1 }))
  })

  it('attaches a guest card and gives a coffee for free', async () => {
    mockApi.scanBonusCard.mockResolvedValue({ customerName: 'Айгерим', goal: 7, progress: 2, rewards: 1 })
    const { container } = await renderIntoDocument(<PosOrderScreen />)
    await waitFor(() => expect(container.textContent).toContain('Латте'))

    await typeInto(container.querySelector<HTMLInputElement>('[aria-label="Номер бонусной карты"]')!, '0123456789')
    await clickElement(findButton('Найти'))
    await waitFor(() => expect(container.textContent).toContain('Айгерим'))
    // Nothing to give yet: only coffees can be free.
    await clickElement(container.querySelector('[aria-label="Добавить Круассан"]')!)
    expect(container.querySelector('[aria-label="Больше бесплатных"]')).toBeNull()

    await clickElement(container.querySelector('[aria-label="Добавить Латте"]')!)
    await clickElement(container.querySelector('[aria-label="Добавить Латте"]')!)
    await clickElement(container.querySelector('[aria-label="Больше бесплатных"]')!)
    expect(container.querySelector('footer')!.textContent!.replace(/\s/g, '')).toContain('2400₸')
    await clickElement(findButton('Создать заказ'))

    await waitFor(() => expect(mockApi.createOrder).toHaveBeenCalled())
    expect(mockApi.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ atCounter: true, loyaltyCode: '0123456789', freeCoffees: 1 }),
    )
    // The next guest starts without the previous card.
    await waitFor(() => expect(container.textContent).not.toContain('Айгерим'))
  })

  it('groups the menu by category and filters when a tab is chosen', async () => {
    const { container } = await renderIntoDocument(<PosOrderScreen />)

    await waitFor(() => {
      if (!container.textContent?.includes('Круассан')) throw new Error('menu not loaded')
    })

    // Both category headings shown initially.
    const headings = [...container.querySelectorAll('h2')].map((node) => node.textContent)
    expect(headings).toContain('Кофе')
    expect(headings).toContain('Выпечка')

    // Choosing "Выпечка" hides the coffee group.
    const bakeryTab = [...container.querySelectorAll('[role="tab"]')].find(
      (node) => node.textContent === 'Выпечка',
    )
    if (!bakeryTab) throw new Error('bakery tab missing')
    await clickElement(bakeryTab)

    expect(container.textContent).toContain('Круассан')
    expect(container.textContent).not.toContain('Латте')
  })
})
