import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, apiPut, apiUpload, resolveAssetUrl } from '../api/client'
import type { Company } from '../api/manage'
import { Appearance } from './Appearance'
import { BrandHeader, Contacts } from './BrandHeader'
import { cream, emptyBrand, emptyContent, sampleLogo, validTheme, variables, type Branding, type Content, type Theme } from './theme'
import s from './Branding.module.css'

type Branch = { id: number; name: string; content: Content | null }
type Settings = { id: number; enabled: boolean; branding: Branding | null; branches: Branch[] }
const contacts = {
  instagram: ['Instagram', '@coffee'],
  whatsapp: ['WhatsApp', '+7 700 000 00 00'],
  phone: ['Телефон', '+7 700 000 00 00'],
  website: ['Сайт', 'https://example.kz'],
}

export function ManagerBranding() {
  return <main className={s.manager}>
    <Link to="/staff">← Назад</Link><h1>Брендинг</h1>
    <LoadSettings url="/branding" manager />
  </main>
}

export function BrandingPanel({ companies, isSuper }: { companies: Company[]; isSuper: boolean }) {
  const [id, setId] = useState(companies[0]?.id)
  if (!id) return <p>Сначала создайте сеть.</p>
  return <>
    {isSuper && <label className={s.selector}>Сеть
      <select value={id} onChange={e => setId(Number(e.target.value))}>
        {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>}
    <LoadSettings key={id} url={'/branding?companyId=' + id} isSuper={isSuper} />
  </>
}

function LoadSettings({ url, manager = false, isSuper = false }: { url: string; manager?: boolean; isSuper?: boolean }) {
  const [settings, setSettings] = useState<Settings>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [branchId, setBranchId] = useState(0)
  useEffect(() => {
    let cancelled = false
    apiGet<Settings>(url).then(data => {
      if (cancelled) return
      setSettings(data)
      if (manager) setBranchId(data.branches[0]?.id ?? 0)
    }).catch(() => { if (!cancelled) setError('Не удалось загрузить оформление') })
    return () => { cancelled = true }
  }, [url, manager])

  if (!settings) return <p role="status">{error || 'Загружаем оформление…'}</p>
  const branch = settings.branches.find(b => b.id === branchId)
  const path = '/branding/' + settings.id
  return <div className={s.panel}>
    {isSuper && <label className={s.toggle}>
      <input type="checkbox" checked={settings.enabled} disabled={busy} onChange={async () => {
        setBusy(true)
        setError('')
        try {
          await apiPut(path + '/enabled', !settings.enabled)
          setSettings({ ...settings, enabled: !settings.enabled })
        } catch { setError('Не удалось изменить доступ') }
        finally { setBusy(false) }
      }} />Разрешить брендинг сети
    </label>}
    {error && <p role="alert">{error}</p>}
    {!settings.enabled ? <p>Брендинг отключён. Клиенты видят стандартное оформление.</p>
      : manager && !branch ? <p>Нет доступных кофеен.</p> : <>
      <label>Область изменений
        <select disabled={busy} value={branchId} onChange={e => setBranchId(Number(e.target.value))}>
          {!manager && <option value={0}>Вся сеть</option>}
          {settings.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <Editor key={branchId} path={path} base={settings.branding ?? emptyBrand} branch={branch}
        busy={busy} setBusy={setBusy} saved={draft => {
          if (branch) setSettings({ ...settings, branches: settings.branches.map(b =>
            b === branch ? { ...b, content: draft.content } : b) })
          else setSettings({ ...settings, branding: draft })
        }} />
    </>}
  </div>
}

function Editor({ path, base, branch, busy, setBusy, saved }: {
  path: string; base: Branding; branch: Branch | undefined
  busy: boolean; setBusy: (busy: boolean) => void; saved: (brand: Branding) => void
}) {
  const tabs = branch ? ['Главная', 'Контакты', 'Предпросмотр'] :
    ['Основное', 'Оформление', 'Главная', 'Контакты', 'Предпросмотр']
  const [tab, setTab] = useState(tabs[0])
  const [draft, setDraft] = useState(branch ? { ...base, content: branch.content ?? emptyContent } : base)
  const [suggestions, setSuggestions] = useState<Theme[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const content = draft.content
  const preview = { ...content }
  if (branch) for (const key of Object.keys(preview) as (keyof Content)[]) preview[key] ||= base.content[key]
  const theme = draft.theme ?? cream
  const update = (patch: Partial<Branding>) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
    setError('')
  }
  const editContent = (patch: Partial<Content>) => update({ content: { ...content, ...patch } })

  async function save() {
    if (!branch && !validTheme(theme)) return setError('Проверьте контраст на вкладке «Оформление»')
    if (content.website && (!/^https:\/\/\S+$/.test(content.website) || !URL.canParse(content.website)))
      return setError('Укажите адрес сайта, начиная с https://')
    if (content.instagram && !/^@?[a-zA-Z0-9._]{1,30}$/.test(content.instagram))
      return setError('Укажите имя в Instagram без ссылки')
    if ([content.phone, content.whatsapp].some(v => v && !/^\+?[0-9 ()-]{5,23}$/.test(v)))
      return setError('Проверьте номера телефона и WhatsApp')
    setBusy(true)
    setError('')
    try {
      await apiPut(branch ? path + '/shops/' + branch.id : path, branch ? content : draft)
      saved(draft)
      setMessage('Изменения сохранены')
    } catch { setError('Не удалось сохранить. Проверьте поля и права доступа.') }
    finally { setBusy(false) }
  }

  function imageField(logo: boolean) {
    const current = logo ? draft.logo : content.banner
    const apply = (value: string, colors: Theme[]) => {
      if (logo) { update({ logo: value }); setSuggestions(colors) }
      else editContent({ banner: value })
    }
    return <div className={s.media}>
      {current && <img src={resolveAssetUrl(current)} alt={logo ? 'Логотип' : 'Баннер'} />}
      <label>{logo ? 'Логотип' : 'Баннер на главной'}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={async e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (file.size > 5242880) return setError('Выберите файл до 5 МБ')
          setBusy(true)
          try {
            const colors = logo ? await sampleLogo(file) : []
            const body = new FormData()
            body.append('file', file)
            const result = await apiUpload<{ path: string }>(path + '/images', body)
            apply(result.path, colors)
          } catch { setError('Не удалось загрузить изображение. Используйте PNG, JPEG, WebP или GIF до 5 МБ.') }
          finally { setBusy(false) }
        }} />
      </label>
      {current && <button type="button" onClick={() => apply('', [])}>Убрать</button>}
    </div>
  }

  return <fieldset className={s.editor} disabled={busy}>
    {branch && <small>Пустые поля наследуют настройки сети.</small>}
    <div className={s.tabs}>{tabs.map(t =>
      <button type="button" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Основное' && <>
      {imageField(true)}
      {suggestions.length > 0 && <small>Палитры из логотипа доступны на вкладке «Оформление».</small>}
      <label>Публичное название<input maxLength={80} value={draft.name} onChange={e => update({ name: e.target.value })} /></label>
      <label>Слоган<input maxLength={140} value={draft.slogan} onChange={e => update({ slogan: e.target.value })} /></label>
    </>}
    {tab === 'Оформление' && <Appearance value={draft.theme} change={theme => update({ theme })} suggestions={suggestions} />}
    {tab === 'Главная' && <>
      {!branch && <label>Приветствие<input maxLength={100} value={content.greeting}
        placeholder="Автоматически по времени суток" onChange={e => editContent({ greeting: e.target.value })} /></label>}
      {imageField(false)}
    </>}
    {tab === 'Контакты' && (Object.keys(contacts) as (keyof typeof contacts)[]).map(key =>
      <label key={key}>{contacts[key][0]}<input value={content[key]} maxLength={key === 'website' ? 300 : key === 'instagram' ? 31 : 24}
        placeholder={(branch && base.content[key]) || contacts[key][1]} onChange={e => editContent({ [key]: e.target.value })} /></label>)}
    {tab === 'Предпросмотр' && <div className={s.preview} style={variables(theme) as CSSProperties}>
      <BrandHeader brand={{ ...draft, content: preview }} />
      <strong>{preview.greeting || 'Доброе утро'}</strong>
      <div className={s.sample}>Латте <span>1 200 ₸</span></div>
      <div className={s.cta}>В корзину</div>
      <Contacts content={preview} />
    </div>}
    <div className={s.row}>
      <button className={s.save} type="button" onClick={save}>{busy ? 'Подождите…' : 'Сохранить'}</button>
      {message && <span role="status">{message}</span>}
      {error && <span role="alert">{error}</span>}
    </div>
  </fieldset>
}
