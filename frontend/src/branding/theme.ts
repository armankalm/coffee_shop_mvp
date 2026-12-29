export type Content = {
  greeting: string
  banner: string
  instagram: string
  whatsapp: string
  phone: string
  website: string
}
export type Branding = { name: string; slogan: string; logo: string; theme: Theme | null; content: Content }
export type Theme = {
  accent: string
  secondary: string
  background: string
  surface: string
  dark: boolean
  radius: number
  font: string
}
export const emptyContent: Content = { greeting: '', banner: '', instagram: '', whatsapp: '', phone: '', website: '' }
export const emptyBrand: Branding = { name: '', slogan: '', logo: '', theme: null, content: emptyContent }

function palette(accent: string, secondary: string, background: string, dark = false): Theme {
  return { accent, secondary, background, dark, surface: dark ? '#242424' : '#FFFFFF', radius: 18, font: 'Inter' }
}

export const cream = palette('#B5562B', '#9A4521', '#FBF7F1')
export const presets = {
  Espresso: palette('#6F4E37', '#86502D', '#F8F3ED'),
  Matcha: palette('#52764A', '#365A31', '#F3F6EF'),
  Midnight: palette('#D4A574', '#F2C695', '#151515', true),
  Strawberry: palette('#C94F69', '#9C2844', '#FFF3F5'),
  Ocean: palette('#2667D8', '#17479D', '#F2F6FF'),
  Citrus: palette('#CB510D', '#A13B06', '#FFF8EE'),
}

function rgb(hex: string) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
}
function hex(channels: number[]) {
  return '#' + channels.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')
}
function mix(a: string, b: string, amount: number) {
  const other = rgb(b)
  return hex(rgb(a).map((x, i) => x * (1 - amount) + other[i]! * amount))
}
function luminance(color: string) {
  const linear = rgb(color).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
  return .2126 * linear[0]! + .7152 * linear[1]! + .0722 * linear[2]!
}
export function contrast(a: string, b: string) {
  const x = luminance(a) + .05
  const y = luminance(b) + .05
  return Math.max(x, y) / Math.min(x, y)
}
function ink(color: string) {
  return contrast(color, '#ffffff') >= 4.5 ? '#ffffff' : '#000000'
}

export function validTheme(t: Theme) {
  const text = t.dark ? '#ffffff' : '#000000'
  return [t.background, t.surface].every(bg => contrast(text, bg) >= 4.5)
}

export function variables(t: Theme): Record<string, string> {
  if (!validTheme(t)) return {}
  const { background: bg, surface, accent, secondary, dark, radius, font } = t
  const text = dark ? '#ffffff' : '#000000'
  // Keep the chosen button fill. Adapt textual accents independently for light and dark surfaces.
  function readable(color: string) {
    for (let i = 0; i <= 20; i++) {
      const candidate = mix(color, text, i / 20)
      if ([bg, surface].every(base => contrast(base, candidate) >= 4.5)) return candidate
    }
    return text
  }
  return {
    '--brand-scheme': dark ? 'dark' : 'light',
    '--welcome-overlay': 'var(--text) 62%',
    '--bg': bg, '--surface': surface, '--surface-2': mix(surface, bg, .6),
    '--text': readable(mix(text, bg, .12)), '--text-muted': readable(mix(text, bg, .48)),
    '--accent': accent, '--on-accent': ink(accent), '--accent-text': readable(accent),
    '--accent-alt': readable(secondary), '--secondary': secondary, '--on-secondary': ink(secondary),
    '--accent-soft': mix(surface, accent, .1), '--border': mix(surface, text, .18),
    '--ink-soft': mix(surface, text, .32), '--skeleton': mix(surface, text, .1), '--skeleton-shine': surface,
    '--success': readable('#339562'), '--danger': readable('#d35044'), '--warning': readable('#bf7900'),
    '--warning-soft': mix(surface, '#bf7900', .1), '--success-soft': mix(surface, '#339562', .12), '--danger-soft': mix(surface, '#d35044', .1),
    '--font-sans': font + ', system-ui, sans-serif', '--font-serif': font + ', system-ui, sans-serif',
    '--r-lg': radius * 1.35 + 'px', '--r-md': radius + 'px', '--r-sm': radius * .7 + 'px',
    '--button-radius': radius + 'px',
  }
}

export function logoPalettes(pixels: Uint8ClampedArray) {
  const counts = new Map<string, number>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) continue
    const channels = Array.from(pixels.slice(i, i + 3))
    const color = hex(channels.map(x => (x >> 4) * 17))
    const weight = Math.max(...channels) - Math.min(...channels) > 24 ? 10 : 1
    counts.set(color, (counts.get(color) ?? 0) + weight)
  }
  const [main, second] = [...counts.keys()].sort((a,b) => counts.get(b)! - counts.get(a)!)
  if (!main) return []
  const light = mix(main, '#000000', .25)
  return [
    palette(light, mix(second ?? main, '#000000', .45), mix(main, '#ffffff', .93)),
    palette(mix(main, '#ffffff', .4), mix(second ?? main, '#ffffff', .65), mix(main, '#000000', .87), true),
    palette(mix(second ?? main, '#000000', .46), light, mix(main, '#ffffff', .82)),
  ]
}

export async function sampleLogo(file: File) {
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0, 64, 64)
  image.close()
  return logoPalettes(ctx.getImageData(0, 0, 64, 64).data)
}
