import type { RenderOptions } from 'pele'
import { parseColor } from '../lib/resolve-svg'

export type ColorKey =
  | 'bg'
  | 'fg'
  | 'muted'
  | 'line'
  | 'surface'
  | 'surfaceAlt'
  | 'border'
  | 'accent'

export type ThemeColors = Record<ColorKey, string>

export interface Theme {
  id: string
  name: string
  /** Hint for UI chrome; does not affect the diagram. */
  dark: boolean
  colors: ThemeColors
  /** Exactly eight chart colors, mapped to --pele-series-1..8. */
  series: string[]
  font: string
  radius: number
  /** Base text size in px; affects layout, so it is passed to render() rather than set as a CSS variable. */
  fontSize: number
  /** Scale the diagram back to its default-size footprint so only the text appears larger. */
  keepSize: boolean
}

export const DEFAULT_FONT_SIZE = 16
export const FONT_SIZE_RANGE = { min: 10, max: 32 }

export const COLOR_LABELS: Record<ColorKey, string> = {
  bg: 'Background',
  fg: 'Text',
  muted: 'Muted text',
  line: 'Lines',
  surface: 'Node fill',
  surfaceAlt: 'Alt fill',
  border: 'Borders',
  accent: 'Accent',
}

const VAR_NAMES: Record<ColorKey, string> = {
  bg: '--pele-bg',
  fg: '--pele-fg',
  muted: '--pele-muted',
  line: '--pele-line',
  surface: '--pele-surface',
  surfaceAlt: '--pele-surface-alt',
  border: '--pele-border',
  accent: '--pele-accent',
}

/** CSS custom properties understood by Pele, keyed by full property name. */
export function themeToVars(theme: Theme, fontStack: string, monoStack: string): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const key of Object.keys(VAR_NAMES) as ColorKey[]) vars[VAR_NAMES[key]] = theme.colors[key]
  theme.series.forEach((c, i) => (vars[`--pele-series-${i + 1}`] = c))
  Object.assign(vars, inkVars(theme.colors))
  vars['--pele-font'] = fontStack
  vars['--pele-font-mono'] = monoStack
  vars['--pele-radius'] = `${theme.radius}px`
  return vars
}

function luminance(color: string): number | null {
  const rgb = parseColor(color)
  if (!rgb) return null
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = rgb.map((v) => linear(v / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Pele (1.12+) writes labels on colored fills with `--pele-fg-on-light` or `--pele-fg-on-dark`,
 * choosing by the fill's luminance against its defaults (#1f1f1f and #fff). Use the theme's own
 * text or background color for each side when it is at least about as dark or light as that
 * default, so labels match the theme without losing contrast.
 */
export function inkVars(colors: Pick<ThemeColors, 'fg' | 'bg'>): Record<string, string> {
  const shades = [colors.fg, colors.bg]
    .map((color) => ({ color, l: luminance(color) }))
    .filter((s): s is { color: string; l: number } => s.l !== null)
    .sort((a, b) => a.l - b.l)
  const vars: Record<string, string> = {}
  const darkest = shades[0]
  const lightest = shades[shades.length - 1]
  if (darkest && darkest.l <= 0.02) vars['--pele-fg-on-light'] = darkest.color
  if (lightest && lightest.l >= 0.8) vars['--pele-fg-on-dark'] = lightest.color
  return vars
}

/**
 * Hands the theme's chart colors to Pele as diagram config so it can pick readable label
 * colors for each pie slice. A diagram's own front-matter palette still takes precedence.
 */
export function themeToConfig({ series }: Pick<Theme, 'series'>): RenderOptions['config'] {
  return { themeVariables: Object.fromEntries(series.map((color, i) => [`pie${i + 1}`, color])) }
}
