// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as manageApi from '../../api/manage'
import * as ranks from '../../api/ranks'
import * as shopsApi from '../../api/shops'
import * as auth from '../../auth/AuthContext'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, typeInto, waitFor } from '../../testUtils/dom'
import { ManageScreen } from './ManageScreen'

const NETWORK = { id: 1, name: 'Brew', blocked: false, blockedReason: null, shopCount: 2, staffCount: 1 }
const shop = (id: number, companyId: number) => ({
  id,
  name: `Shop ${id}`,
  address: 'A',
  cityId: 1,
  cityName: 'Алматы',
  status: 'OPEN',
  companyId,
  companyName: 'Brew',
})
const BARISTA: manageApi.ManagedUser = {
  id: 7,
  email: 'b@t.kz',
  name: 'Бариста Аня',
  phone: null,
  role: 'BARISTA',
  companyId: 1,
  companyName: 'Brew',
  allShops: false,
  shopIds: [10],
  blocked: false,
  hasPassword: false,
  createdAt: '2026-01-01T00:00:00Z',
}

async function clickButton(text: string) {
  await waitFor(() => findButton(text))
  await clickElement(findButton(text))
}

const field = (label: string) => document.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)

async function renderAs(role: string, url = '/manage') {
  vi.spyOn(auth, 'useAuth').mockReturnValue({
    session: { email: 'me@t.kz', role, accessToken: 'a', refreshToken: 'r' },
  } as unknown as ReturnType<typeof auth.useAuth>)
  await renderIntoDocument(
    <MemoryRouter initialEntries={[url]}>
      <ManageScreen />
    </MemoryRouter>,
  )
}

describe('ManageScreen', () => {
  beforeEach(() => {
    vi.spyOn(manageApi, 'getCompanies').mockResolvedValue([NETWORK])
    vi.spyOn(manageApi, 'getManagedShops').mockResolvedValue([shop(10, 1), shop(11, 1)])
    vi.spyOn(manageApi, 'getManagedUsers').mockResolvedValue({ items: [BARISTA], total: 1, page: 0, pageCount: 1 })
    vi.spyOn(shopsApi, 'getCities').mockResolvedValue([])
  })

  afterEach(async () => {
    await cleanupDocument()
    vi.restoreAllMocks()
  })

  it.each(['ADMIN', 'SUPER_ADMIN'])('opens the selected shop privileges directly for %s', async role => {
    const load = vi.spyOn(ranks, 'getSettings').mockResolvedValue({
      tiers: [], reviews: [], program: { enabled: true, includePast: false, idleDays: 30, dropSteps: 1, perks: [] },
    })
    await renderAs(role, '/manage?tab=ranks&shop=11')
    expect(findButton('Рейтинг и привилегии').getAttribute('aria-pressed')).toBe('true')
    expect(load).toHaveBeenCalledWith(11)
    expect(findButton('Сохранить привилегии').closest('details')).toBeNull()
    await clickButton('Кофейни')
    await clickButton('Рейтинг и привилегии')
    expect(load).toHaveBeenLastCalledWith(11)
  })

  it('network admin edits shop access but gets no blocking or passwords', async () => {
    const update = vi.spyOn(manageApi, 'updateAccess').mockResolvedValue(BARISTA)
    await renderAs('ADMIN')

    await waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('Brew'))
    expect(() => findButton('Сети')).toThrow()
    await clickButton('Сотрудники')
    await clickButton('Бариста Аня')
    expect(() => findButton('Заблокировать')).toThrow()
    expect(field('Новый пароль')).toBeNull()

    const shop11 = [...document.querySelectorAll('label')].find((label) => label.textContent?.includes('Shop 11'))
    await clickElement(shop11!.querySelector('input')!)
    await clickButton('Сохранить доступ')
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(7, { role: 'BARISTA', companyId: 1, allShops: false, shopIds: [10, 11] }),
    )
  })

  it('network admin reads the action history', async () => {
    const load = vi.spyOn(manageApi, 'getAdminActions').mockResolvedValue({
      items: [{
        id: 1, createdAt: '2026-12-30T06:00:00Z', actorEmail: 'a@t.kz', actorName: null, actorRole: 'ADMIN',
        companyId: 1, action: 'Изменение товара', target: 'Латте', details: 'Цена: 1200 → 1400',
      }],
      total: 31, page: 0, pageCount: 2,
    })
    await renderAs('ADMIN')
    await clickButton('История')
    await waitFor(() => expect(document.body.textContent).toContain('Изменение товара: Латте'))
    expect(document.body.textContent).toContain('Цена: 1200 → 1400')
    expect(field('Сеть')).toBeNull()
    await clickButton('Дальше')
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(null, 1))
  })

  it('super admin blocks a network and sets a password', async () => {
    const block = vi.spyOn(manageApi, 'blockCompany').mockResolvedValue(undefined)
    const setPassword = vi.spyOn(manageApi, 'setUserPassword').mockResolvedValue(undefined)
    await renderAs('SUPER_ADMIN')

    await clickButton('Brew')
    await typeInto(field('Причина блокировки')!, 'долг')
    await clickButton('Заблокировать сеть')
    await waitFor(() => expect(block).toHaveBeenCalledWith(1, 'долг'))

    await clickButton('Люди')
    await clickButton('Бариста Аня')
    await typeInto(field('Новый пароль')!, 'long password')
    await clickButton('Задать пароль')
    await waitFor(() => expect(setPassword).toHaveBeenCalledWith(7, 'long password'))
  })
})
