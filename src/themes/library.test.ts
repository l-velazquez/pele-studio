// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { PRESETS } from './presets'
import { parseTheme, readThemes, writeThemes } from './library'

it('round-trips every preset as an independent custom theme', () => {
  const themes = PRESETS.map(parseTheme)
  writeThemes(themes)
  expect(readThemes()).toEqual(themes)
  expect(themes[0].id).not.toBe(PRESETS[0].id)
  writeThemes([])
  expect(readThemes()).toEqual([])
})

it('rejects broken palettes, unknown fonts and invalid dimensions', () => {
  for (const patch of [{ series: [] }, { font: 'missing' }, { radius: -1 }, { fontSize: 99 },
    { colors: { ...PRESETS[0].colors, fg: 'url(external)' } }]) {
    expect(() => parseTheme({ ...PRESETS[0], ...patch })).toThrow()
  }
})
