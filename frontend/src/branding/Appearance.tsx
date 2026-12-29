import { cream, presets, validTheme, type Theme } from './theme'
import s from './Branding.module.css'

const labels = { accent: 'Основной', secondary: 'Дополнительный', background: 'Фон', surface: 'Карточки' }

export function Appearance({ value, suggestions, change }: {
  value: Theme | null
  suggestions: Theme[]
  change: (theme: Theme | null) => void
}) {
  const theme = value ?? cream
  const update = (patch: Partial<Theme>) => change({ ...theme, ...patch })
  function swatch(title: string, t: Theme) {
    const selected = (Object.keys(t) as (keyof Theme)[]).every(key => theme[key] === t[key])
    return <button key={title} type="button" aria-pressed={selected} onClick={() => change(t)}
      style={{ background: t.background, color: t.dark ? '#fff' : '#111' }}>
      <i style={{ background: t.accent }} />{title}
    </button>
  }
  return <>
    <div className={s.swatches}>{Object.entries(presets).map(([name, t]) => swatch(name, t))}</div>
    {suggestions.length > 0 && <>
      <strong>Палитры из логотипа</strong>
      <div className={s.swatches}>{suggestions.map((t, i) => swatch('Вариант ' + (i + 1), t))}</div>
    </>}
    <div className={s.row}>
      <strong>Своя тема</strong>
      <button type="button" onClick={() => change(null)}>Вернуть стандартную</button>
    </div>
    <label>Режим
      <select value={theme.dark ? 'dark' : 'light'} onChange={e => {
        const dark = e.target.value === 'dark'
        update({ dark, background: dark ? '#151515' : '#FBF7F1', surface: dark ? '#242424' : '#FFFFFF' })
      }}>
        <option value="light">Светлый</option><option value="dark">Тёмный</option>
      </select>
    </label>
    <div className={s.colors}>
      {(Object.keys(labels) as (keyof typeof labels)[]).map(key =>
        <label key={key}>{labels[key]}
          <span><input type="color" value={theme[key]} onChange={e => update({ [key]: e.target.value })} />
            {theme[key].toUpperCase()}</span>
        </label>)}
    </div>
    {!validTheme(theme) && <p role="alert">Для читаемости текста сделайте фон и карточки {theme.dark ? 'темнее' : 'светлее'} или смените режим.</p>}
    <small>Цвет текста и ссылок автоматически подстраивается под фон.</small>
    <label>Шрифт
      <select value={theme.font} onChange={e => update({ font: e.target.value })}>
        {['Inter', 'Georgia', 'Arial', 'Verdana'].map(font => <option key={font}>{font}</option>)}
      </select>
    </label>
    <label>Скругление кнопок и карточек · {theme.radius} px
      <input type="range" min="0" max="28" value={theme.radius} onChange={e => update({ radius: Number(e.target.value) })} />
    </label>
  </>
}
