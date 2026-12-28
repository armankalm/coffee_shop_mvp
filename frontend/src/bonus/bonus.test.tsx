// @vitest-environment jsdom

import jsQR from 'jsqr'
import { encode } from 'uqr'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { toOrderPosition } from '../api/positions'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, waitFor } from '../testUtils/dom'
import { BonusCard } from './BonusCard'
import { freeCoffeeDiscount, freeLabel } from './bonus'

const mockCard = vi.hoisted(() => ({ current: { code: '0123456789', goal: 7, progress: 5, rewards: 0, pending: 1 } }))
vi.mock('../api/loyalty', () => ({ getMyBonusCard: () => Promise.resolve(mockCard.current) }))

describe('bonuses', () => {
  afterEach(cleanupDocument)

  it('makes the most expensive coffees free', () => {
    const coffees = [
      { unitPrice: 800, quantity: 1 },
      { unitPrice: 1200, quantity: 2 },
    ]
    expect(freeCoffeeDiscount(coffees, 0)).toBe(0)
    expect(freeCoffeeDiscount(coffees, 1)).toBe(1200)
    expect(freeCoffeeDiscount(coffees, 3)).toBe(3200)
  })

  it('labels free cups on the kitchen board', () => {
    expect(freeLabel(1, 0)).toBeNull()
    const dto = {
      id: 1, orderId: 1, shopId: 1, orderNumber: '1', title: 'Латте', quantity: 3, freeQuantity: 1,
      status: 'NEW' as const, statusNameRu: 'Новый', createdAt: '2026-12-28T10:00:00Z',
    }
    expect(toOrderPosition(dto).freeLabel).toBe('1 из 3 бесплатно по бонусам')
    expect(toOrderPosition({ ...dto, quantity: 1 }).freeLabel).toBe('Бесплатно по бонусам')
  })

  it('shows the progress and opens the QR code', async () => {
    const { container } = await renderIntoDocument(<BonusCard />)
    await waitFor(() => expect(container.textContent).toContain('До бесплатного кофе: 2'))
    expect(container.querySelectorAll('[data-filled="true"]')).toHaveLength(5)
    await clickElement(findButton('Мой QR'))
    expect(container.querySelector('[role="dialog"] svg[role="img"]')).not.toBeNull()
    expect(container.textContent).toContain('012 345 6789')
  })

  it('draws a code that the scanner reads', () => {
    const { data, size } = encode('0123456789', { ecc: 'M', border: 4 })
    const scale = 4
    const side = size * scale
    const pixels = new Uint8ClampedArray(side * side * 4)
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const shade = data[Math.floor(y / scale)]![Math.floor(x / scale)] ? 0 : 255
        pixels.set([shade, shade, shade, 255], (y * side + x) * 4)
      }
    }
    expect(jsQR(pixels, side, side)?.data).toBe('0123456789')
  })
})
