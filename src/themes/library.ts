import { FONTS } from './fonts'
import { COLOR_LABELS, FONT_SIZE_RANGE, type ColorKey, type Theme } from './types'

const key = 'pele-studio:themes:v1'
const color = (value: unknown) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)

const customId = (name: string) => 'custom:' + name.toLowerCase()

export function parseTheme(value: unknown): Theme {
  const t = value as Theme
  if (!t || typeof t.name !== 'string' || !t.name.trim() || t.name.length > 60 ||
      typeof t.dark !== 'boolean' || typeof t.keepSize !== 'boolean' ||
      !FONTS.some(f => f.id === t.font) ||
      !Number.isInteger(t.fontSize) || t.fontSize < FONT_SIZE_RANGE.min || t.fontSize > FONT_SIZE_RANGE.max ||
      !Number.isFinite(t.radius) || t.radius < 0 || t.radius > 24 ||
      !Array.isArray(t.series) || t.series.length !== 8 || !t.series.every(color) ||
      !t.colors || !Object.keys(COLOR_LABELS).every(k => color(t.colors[k as keyof Theme['colors']]))) {
    throw new Error('Choose a valid Pele Studio theme JSON file.')
  }
  const name = t.name.trim()
  // Copy only the known colors so extra keys in a file or link are never stored.
  const colors = Object.fromEntries(Object.keys(COLOR_LABELS).map(k => [k, t.colors[k as ColorKey]])) as Theme['colors']
  return { id: customId(name), name, dark: t.dark, colors,
    series: t.series, font: t.font, fontSize: t.fontSize, keepSize: t.keepSize, radius: t.radius }
}

export function readThemes(): Theme[] {
  const items = JSON.parse(localStorage.getItem(key) ?? '[]')
  return items.map(parseTheme)
}

export function writeThemes(items: Theme[]) {
  localStorage.setItem(key, JSON.stringify(items))
}

/** Saves a theme without replacing a different one of the same name. Returns it as saved. */
export function addTheme(value: Theme): Theme {
  const theme = parseTheme(value)
  const current = readThemes()
  const same = current.find(t => t.id === theme.id)
  if (same && JSON.stringify(same) === JSON.stringify(theme)) return same
  let { id, name } = theme
  for (let n = 2; current.some(t => t.id === id); n++) {
    const suffix = ` (${n})`
    name = theme.name.slice(0, 60 - suffix.length) + suffix
    id = customId(name)
  }
  const saved = { ...theme, id, name }
  writeThemes([saved, ...current])
  return saved
}
