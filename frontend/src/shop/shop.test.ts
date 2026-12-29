import { describe, expect, it } from 'vitest'

import type { CoffeeShopDto } from '../api/shops'
import { distanceKm, formatDistance, parsePoint, sortByDistance } from './geo'
import { isShopOpen, shopStatusLabel } from './shopStatus'

const shop = (patch: Partial<CoffeeShopDto>): CoffeeShopDto => ({
  id: 1,
  name: 'Shop',
  city: { id: 1, name: 'Алматы', region: '' },
  address: 'A',
  status: 'OPEN',
  statusNameRu: 'Открыто',
  ...patch,
})

describe('shop status', () => {
  it('uses the server answer and shows the hours', () => {
    const hours = { opensAt: '08:00', closesAt: '22:00' }
    expect(shopStatusLabel(shop({ ...hours, openNow: true }))).toBe('Открыто до 22:00')
    expect(shopStatusLabel(shop({ ...hours, openNow: false }))).toBe('Закрыто до 08:00')
    expect(isShopOpen(shop({ ...hours, openNow: false }))).toBe(false)
  })

  it('keeps the plain status for closed shops and shops without hours', () => {
    const closed = { status: 'TEMPORARILY_CLOSED', statusNameRu: 'Временно закрыто', openNow: false }
    expect(shopStatusLabel(shop({ ...closed, opensAt: '08:00', closesAt: '22:00' }))).toBe('Временно закрыто')
    expect(shopStatusLabel(shop({ openNow: true }))).toBe('Открыто')
    expect(isShopOpen(shop({}))).toBe(true)
  })
})

describe('geo', () => {
  const almaty = { latitude: 43.2389, longitude: 76.8897 }
  const astana = { latitude: 51.1282, longitude: 71.4304 }

  it('measures and formats distances', () => {
    expect(distanceKm(almaty, astana)).toBeGreaterThan(940)
    expect(distanceKm(almaty, astana)).toBeLessThan(990)
    expect(formatDistance(0.354)).toBe('350 м')
    expect(formatDistance(0.999)).toBe('1 км')
    expect(formatDistance(1.24)).toBe('1,2 км')
  })

  it('puts the nearest shop first and shops without coordinates last', () => {
    const shops = [shop({ id: 1 }), shop({ id: 2, ...astana }), shop({ id: 3, ...almaty }), shop({ id: 4 })]
    expect(sortByDistance(shops, almaty).map((item) => item.shop.id)).toEqual([3, 2, 1, 4])
  })

  it('parses coordinates copied from a map', () => {
    expect(parsePoint(' 43.238949, 76.889709 ')).toEqual({ latitude: 43.238949, longitude: 76.889709 })
    expect(parsePoint('43.2')).toBeNull()
    expect(parsePoint('143.2, 76.8')).toBeNull()
    expect(parsePoint('Абая 52')).toBeNull()
  })
})
