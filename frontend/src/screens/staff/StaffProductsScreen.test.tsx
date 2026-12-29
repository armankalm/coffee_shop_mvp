// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as adminApi from '../../api/adminProducts'
import type { ProductDto } from '../../api/products'
import * as auth from '../../auth/AuthContext'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, waitFor } from '../../testUtils/dom'
import { StaffProductsScreen } from './StaffProductsScreen'

vi.mock('../../staff/useStaffShops', () => ({
  useStaffShops: () => ({ shops: [{ id: 5, name: 'S' }], selectedShopId: 5, selectShop: vi.fn(), loading: false, error: null }),
}))

const latte: ProductDto = {
  id: 1,
  name: 'Латте',
  category: 'COFFEE',
  categoryNameRu: 'Кофе',
  basePrice: 1000,
  available: true,
  imagePath: null,
  description: null,
  availableToppings: [],
}

async function renderAs(role: string, products = [latte]) {
  vi.spyOn(auth, 'useAuth').mockReturnValue({ session: { role } } as unknown as ReturnType<typeof auth.useAuth>)
  vi.spyOn(adminApi, 'getShopProducts').mockResolvedValue(products)
  await renderIntoDocument(
    <MemoryRouter>
      <StaffProductsScreen />
    </MemoryRouter>,
  )
  await waitFor(() => findButton('На стоп'))
}

describe('StaffProductsScreen', () => {
  afterEach(async () => {
    await cleanupDocument()
    vi.restoreAllMocks()
  })

  it('lets a barista stop a product and bring it back, but not edit it', async () => {
    const save = vi
      .spyOn(adminApi, 'setProductAvailability')
      .mockImplementation((_, available) => Promise.resolve({ ...latte, available }))
    await renderAs('BARISTA')
    expect(document.querySelector('a[href="/staff/products/1"]')).toBeNull()

    await clickElement(findButton('На стоп'))
    await waitFor(() => findButton('Вернуть'))
    expect(save).toHaveBeenLastCalledWith(1, false)
    expect(document.body.textContent).toContain('На стопе')

    await clickElement(findButton('Вернуть'))
    await waitFor(() => findButton('На стоп'))
    expect(save).toHaveBeenLastCalledWith(1, true)
  })

  it('stops a topping for this shop only', async () => {
    const save = vi.spyOn(adminApi, 'setToppingAvailability').mockResolvedValue(undefined)
    const oat = { id: 9, name: 'Овсяное', type: 'MILK', typeNameRu: 'Молоко', price: 300, incompatibleWithIds: [], available: true }
    await renderAs('BARISTA', [
      { ...latte, availableToppings: [oat] },
      { ...latte, id: 2, name: 'Раф', availableToppings: [oat] },
    ])

    await clickElement(findButton('Добавки'))
    expect(document.querySelectorAll('li')).toHaveLength(1)
    await clickElement(findButton('На стоп'))
    await waitFor(() => findButton('Вернуть'))
    expect(save).toHaveBeenCalledWith(5, 9, false)
  })

  it('keeps the product on sale when saving fails', async () => {
    vi.spyOn(adminApi, 'setProductAvailability').mockRejectedValue(new Error('Нет связи'))
    await renderAs('MANAGER')
    expect(document.querySelector('a[href="/staff/products/1"]')).not.toBeNull()

    await clickElement(findButton('На стоп'))
    await waitFor(() => expect(document.body.textContent).toContain('Нет связи'))
    expect(document.body.textContent).not.toContain('На стопе')
  })
})
