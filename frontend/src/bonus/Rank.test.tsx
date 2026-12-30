// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, typeInto, waitFor } from '../testUtils/dom'
import { RankSettings } from '../screens/manage/RankSettings'
import { GuestPerks } from '../screens/staff/GuestPerks'
import { RankScreen } from './Rank'

const api = vi.hoisted(() => ({
  getSettings: vi.fn(), saveSettings: vi.fn(), getProgress: vi.fn(), guestPerks: vi.fn(),
}))
vi.mock('../api/ranks', () => api)
vi.mock('../api/products', () => ({
  getProducts: () => Promise.resolve([{ id: 1, name: 'Латте', category: 'COFFEE', basePrice: 800,
    availableToppings: [{ id: 8, name: 'Ванильный сироп', price: 150 }] }]),
}))
vi.mock('../shop/ShopContext', () => ({ useShop: () => ({ shop: { id: 7, name: 'Зебра' } }) }))
vi.mock('./BonusCard', () => ({ BonusCard: () => <p>Мой QR</p> }))
const tiers = [{ name: 'Зёрнышко', threshold: 0 }, { name: 'Любитель кофе', threshold: 100 }]
const perk = { tier: 2, monthly: true, title: 'Круассан' }

describe('coffee ranks', () => {
  afterEach(async () => {
    await cleanupDocument()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('keeps the global rank visible when the shop level drops', async () => {
    api.getProgress.mockResolvedValue({
      userId: 2, tier: 2, tiers, points: 110, orders: 1, shops: 1, drinks: 1, reviewable: [], history: [],
      local: { tier: 1, idleDays: 30, dropSteps: 1, offers: [{ perk, state: 'PAUSED' }] },
    })
    const { container } = await renderIntoDocument(<MemoryRouter><RankScreen /></MemoryRouter>)
    expect(api.getProgress).toHaveBeenCalledWith(7, true)
    expect(container.textContent).toContain('Ур. 2 из 2')
    expect(container.textContent).toContain('Здесь вы на уровне 1')
    expect(container.textContent).toContain('Круассан · ежемесячно')
    expect(container.textContent).toContain('Верните уровень')
  })

  it('saves only configured rewards for the selected shop', async () => {
    const program = { enabled: false, includePast: true, idleDays: 30, dropSteps: 2, perks: [perk] }
    api.getSettings.mockResolvedValue({ tiers, program, reviews: [] })
    const { container } = await renderIntoDocument(<RankSettings shopId={7} />)
    await clickElement(container.querySelector('summary')!)
    await clickElement(container.querySelector('[name=enabled]')!)
    await clickElement(findButton('Любитель кофе'))
    await typeInto(container.querySelector('input[name=perk0]')!, 'Сироп')
    await clickElement(findButton('Сохранить привилегии'))
    await waitFor(() => expect(api.saveSettings).toHaveBeenCalledWith(7, {
      ...program, enabled: true, perks: [{ ...perk, title: 'Сироп' }],
    }))
  })

  it('selects the topping by its menu ID instead of typing a name', async () => {
    const program = { enabled: true, includePast: true, idleDays: 30, dropSteps: 1, perks: [] }
    api.getSettings.mockResolvedValue({ tiers, program, reviews: [] })
    const { container } = await renderIntoDocument(<RankSettings shopId={7} expanded />)
    await clickElement(findButton('Любитель кофе'))
    await clickElement(findButton('Подарок'))
    expect(container.querySelector('input[name=perk0]')).toBeNull()
    const select = container.querySelector('select')!
    await act(async () => {
      select.value = 'TOPPING:8'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await clickElement(findButton('Сохранить привилегии'))
    expect(api.saveSettings).toHaveBeenLastCalledWith(7, {
      ...program, perks: [{ tier: 2, monthly: false, title: 'Ванильный сироп', giftKind: 'TOPPING', giftId: 8 }],
    })
  })

  it('switches a gift to a percentage from 1 through 10', async () => {
    const program = { enabled: true, includePast: true, idleDays: 30, dropSteps: 1, perks: [perk] }
    api.getSettings.mockResolvedValue({ tiers, program, reviews: [] })
    const { container } = await renderIntoDocument(<RankSettings shopId={7} />)
    await clickElement(container.querySelector('summary')!)
    await clickElement(findButton('Любитель кофе'))
    await clickElement(findButton('Скидка'))
    const percent = container.querySelector<HTMLSelectElement>('[name=percent0]')!
    expect(Array.from(percent.options, o => Number(o.value))).toEqual([1,2,3,4,5,6,7,8,9,10])
    await act(async () => {
      percent.value = '8'
      percent.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await clickElement(findButton('Сохранить привилегии'))
    expect(api.saveSettings).toHaveBeenCalledWith(7, {
      ...program, perks: [{ ...perk, title: 'Скидка 8%', discountPercent: 8 }],
    })
  })

  it('keeps changes across rows, resets them and disables decay separately', async () => {
    const program = { enabled: true, includePast: true, idleDays: 30, dropSteps: 1, perks: [perk] }
    api.getSettings.mockResolvedValue({ tiers: [...tiers, { name: 'Кофеман', threshold: 300 }], program, reviews: [] })
    const { container } = await renderIntoDocument(<RankSettings shopId={7} expanded />)
    expect(container.querySelectorAll('select')).toHaveLength(1)
    await clickElement(findButton('Кофеман'))
    await clickElement(findButton('Скидка'))
    await clickElement(findButton('Любитель кофе'))
    expect(findButton('Кофеман').textContent).toContain('5%')
    await clickElement(findButton('Отменить'))
    expect(findButton('Кофеман').textContent).toContain('Добавить')
    await clickElement(container.querySelector('summary')!)
    await clickElement(container.querySelector('[name=decay]')!)
    await clickElement(findButton('Сохранить привилегии'))
    expect(api.saveSettings).toHaveBeenLastCalledWith(7, { ...program, idleDays: 0 })
  })

  it('redeems a scanned gift only after explicit confirmation', async () => {
    api.guestPerks.mockResolvedValueOnce([perk]).mockResolvedValueOnce([])
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const { container } = await renderIntoDocument(<GuestPerks shopId={7} code="1234567890" />)
    await clickElement(findButton('Выдать'))
    expect(api.guestPerks).toHaveBeenCalledTimes(1)
    await clickElement(findButton('Выдать'))
    expect(api.guestPerks).toHaveBeenLastCalledWith(7, '1234567890', perk)
    expect(container.querySelector('button')).toBeNull()
    expect(container.textContent).toContain('Выдано')
  })
})
