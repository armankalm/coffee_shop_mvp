// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as shopsApi from '../api/shops'
import { ShopProvider } from '../shop/ShopContext'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, waitFor } from '../testUtils/dom'
import { LocationsScreen } from './LocationsScreen'

const shop = (id: number, name: string, city: string, latitude: number, longitude: number): shopsApi.CoffeeShopDto => ({
  id,
  name,
  city: { id, name: city, region: '' },
  address: 'A',
  status: 'OPEN',
  statusNameRu: 'Открыто',
  latitude,
  longitude,
})

function mockGeolocation(getCurrentPosition: Geolocation['getCurrentPosition']) {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
}

const names = () => [...document.querySelectorAll('button b')].map((item) => item.textContent)

const render = () =>
  renderIntoDocument(
    <MemoryRouter>
      <ShopProvider>
        <LocationsScreen />
      </ShopProvider>
    </MemoryRouter>,
  )

const inAlmaty: Geolocation['getCurrentPosition'] = (resolve) =>
  resolve({ coords: { latitude: 43.2389, longitude: 76.902 } } as unknown as GeolocationPosition)

const dialog = () => document.querySelector('[role="dialog"]')

describe('LocationsScreen', () => {
  beforeEach(async () => {
    localStorage.clear()
    vi.spyOn(shopsApi, 'getShopsGroupedByCity').mockResolvedValue({
      Астана: [shop(1, 'Астана', 'Астана', 51.1282, 71.4304)],
      Алматы: [shop(2, 'Алматы', 'Алматы', 43.2389, 76.8897)],
    })
    await render()
    await waitFor(() => findButton('Найти ближайшую'))
  })

  afterEach(async () => {
    await cleanupDocument()
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'geolocation')
  })

  it('puts the nearest shop first and shows the distance', async () => {
    expect(names()).toEqual(['Астана', 'Алматы'])
    mockGeolocation((resolve) =>
      resolve({ coords: { latitude: 43.2389, longitude: 76.902 } } as unknown as GeolocationPosition),
    )
    await clickElement(findButton('Найти ближайшую'))
    await waitFor(() => expect(names()).toEqual(['Алматы', 'Астана']))
    expect(document.body.textContent).toContain('1 км')
  })

  it('explains a denied permission and keeps the list', async () => {
    mockGeolocation((_, reject) => reject?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError))
    await clickElement(findButton('Найти ближайшую'))
    await waitFor(() => expect(document.body.textContent).toContain('Нет доступа к геопозиции'))
    expect(names()).toHaveLength(2)
  })

  it('offers the nearest shop on opening and selects it', async () => {
    await cleanupDocument()
    mockGeolocation(inAlmaty)
    await render()
    await waitFor(() => expect(dialog()?.textContent).toContain('Заказать здесь?'))
    expect(dialog()!.textContent).toContain('Алматы')

    await clickElement(findButton('Да, заказать здесь'))
    expect(JSON.parse(localStorage.getItem('drinkit.shop')!)).toMatchObject({ id: 2 })
  })

  it('does not offer a closed or far away shop, and can be declined', async () => {
    await cleanupDocument()
    const almaty = shop(2, 'Алматы', 'Алматы', 43.2389, 76.8897)
    const load = vi.spyOn(shopsApi, 'getShopsGroupedByCity')
    mockGeolocation(inAlmaty)
    load.mockResolvedValue({
      Алматы: [{ ...almaty, openNow: false }],
      Астана: [shop(1, 'Астана', 'Астана', 51.1282, 71.4304)],
    })
    await render()
    await waitFor(() => expect(document.body.textContent).toContain('Сначала ближайшие'))
    expect(dialog()).toBeNull()

    await cleanupDocument()
    load.mockResolvedValue({ Алматы: [almaty] })
    await render()
    await waitFor(() => expect(dialog()).not.toBeNull())
    await clickElement(findButton('Выбрать другую'))
    expect(dialog()).toBeNull()
    expect(localStorage.getItem('drinkit.shop')).toBeNull()
  })
})
