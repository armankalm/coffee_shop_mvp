// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import * as api from '../api/client'
import { cleanupDocument, clickElement, findButton, renderIntoDocument, typeInto } from '../testUtils/dom'
import { BrandingPanel, ManagerBranding } from './BrandingPanel'
import { contrast, logoPalettes, presets, validTheme, variables } from './theme'

const company = { id: 4, name: 'Internal', blocked: false, blockedReason: null, shopCount: 1, staffCount: 1 }
const settings = { id: 4, enabled: true, branding: null, branches: [{ id: 8, name: 'Shop', content: null }] }

afterEach(async () => {
  await cleanupDocument()
  vi.restoreAllMocks()
})

it('previews a draft and saves the selected palette only on request', async () => {
  vi.spyOn(api, 'apiGet').mockResolvedValue(settings)
  const save = vi.spyOn(api, 'apiPut').mockResolvedValue(undefined)
  await renderIntoDocument(<BrandingPanel companies={[company]} isSuper={false} />)
  await typeInto(document.querySelector('input[maxlength="80"]')!, 'New name')
  for (const t of ['Оформление', 'Midnight', 'Предпросмотр']) await clickElement(findButton(t))
  expect(document.body.textContent).toContain('New name')
  expect(save).not.toHaveBeenCalled()
  await clickElement(findButton('Сохранить'))
  expect(save).toHaveBeenCalledWith('/branding/4', expect.objectContaining({ name: 'New name', theme: presets.Midnight }))
})

it('switches networks without carrying drafts and toggles only the current network', async () => {
  const get = vi.spyOn(api, 'apiGet').mockResolvedValueOnce(settings).mockResolvedValueOnce({ ...settings, id: 9 })
  const save = vi.spyOn(api, 'apiPut').mockResolvedValue(undefined)
  await renderIntoDocument(<BrandingPanel companies={[company, { ...company, id: 9, name: 'Other' }]} isSuper />)
  await typeInto(document.querySelector('input[maxlength="80"]')!, 'Draft')
  const select = document.querySelector('select')!
  await act(async () => {
    select.value = '9'
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(get).toHaveBeenLastCalledWith('/branding?companyId=9')
  expect(document.querySelector<HTMLInputElement>('input[maxlength="80"]')!.value).toBe('')
  await clickElement(document.querySelector('input[type="checkbox"]')!)
  expect(save).toHaveBeenCalledWith('/branding/9/enabled', false)
  expect(document.body.textContent).toContain('Брендинг отключён')
})

it('manager edits only the assigned shop content', async () => {
  vi.spyOn(api, 'apiGet').mockResolvedValue(settings)
  const save = vi.spyOn(api, 'apiPut').mockResolvedValue(undefined)
  await renderIntoDocument(<MemoryRouter><ManagerBranding /></MemoryRouter>)
  expect(document.body.textContent).not.toContain('Оформление')
  await clickElement(findButton('Контакты'))
  await typeInto(document.querySelector('input[placeholder="@coffee"]')!, '@shop')
  await clickElement(findButton('Сохранить'))
  expect(save).toHaveBeenCalledWith('/branding/4/shops/8', expect.objectContaining({ instagram: '@shop' }))
})

it('keeps readable foregrounds and ignores transparent logo pixels', () => {
  const suggestions = logoPalettes(new Uint8ClampedArray([0,0,0,0, 255,20,50,255]))
  expect(suggestions).toHaveLength(3)
  expect(logoPalettes(new Uint8ClampedArray(4))).toEqual([])
  for (const t of [...Object.values(presets), ...suggestions]) {
    const v = variables(t)
    expect(contrast(v['--on-accent']!, t.accent)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(v['--accent-alt']!, t.background)).toBeGreaterThanOrEqual(4.5)
  }
  expect(validTheme({ ...presets.Midnight, surface: '#ffffff' })).toBe(false)
})
