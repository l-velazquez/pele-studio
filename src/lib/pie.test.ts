// @vitest-environment jsdom
import { render } from 'pele'
import { expect, it } from 'vitest'
import { inkVars, themeToConfig } from '../themes/types'
import { pieSlices } from './pie'
import { resolveSvg } from './resolve-svg'

const series = ['#777777', '#ff0000', '#ffff00', '#000055', '#00a3a3', '#f59f00', '#c2255c', '#495057']
const vars = Object.fromEntries(series.map((c, i) => [`--pele-series-${i + 1}`, c]))

function labels(svg: string) {
  const doc = new DOMParser().parseFromString(resolveSvg(svg, { vars }), 'image/svg+xml')
  return Array.from(doc.querySelectorAll('.pele-slice-labels text'), t => [t.textContent, t.getAttribute('fill')])
}

it('keeps the series assigned by Pele even for zero and outside labels', () => {
  const slices = pieSlices(render('pie\n "Empty":0\n "Tiny":2\n "A & B":48\n "Other":50').svg)
  expect(slices.map(s => s.index)).toEqual([0, 1, 2, 3])
  expect(slices[2].name).toBe('A & B')
})

it('ignores diagrams that are not pies', () => {
  expect(pieSlices(render('flowchart LR\n A --> B').svg)).toEqual([])
})

it('lets Pele pick readable label colors from the theme palette', () => {
  const { svg } = render('pie\n "Empty":0\n "Tiny":2\n "A & B":48\n "Other":50', { config: themeToConfig({ series }) })
  const found = labels(svg)
  expect(found).toContainEqual(['48%', '#1f1f1f'])
  expect(found).toContainEqual(['50%', '#fff'])
  for (const path of new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('.pele-slice')) {
    expect(path.getAttribute('fill')).toMatch(/--pele-series-\d/)
  }
})

it('uses the selected series for a full circle', () => {
  const { svg } = render('pie\n "All":100', { config: themeToConfig({ series: ['#ffff00'] }) })
  expect(labels(svg)).toContainEqual(['100%', '#1f1f1f'])
})

it('exports a front-matter palette the way the preview shows it', () => {
  const source = '---\nconfig:\n  themeVariables:\n    pie1: "#00ff00"\n---\npie\n "A":60\n "B":40'
  const { svg } = render(source, { config: themeToConfig({ series }) })
  const doc = new DOMParser().parseFromString(resolveSvg(svg, { vars }), 'image/svg+xml')
  expect(pieSlices(svg).map(s => s.color)).toEqual(['#00ff00', undefined])
  const fills = Array.from(doc.querySelectorAll('.pele-slice'), p => p.getAttribute('fill'))
  expect(fills).toEqual(['#00ff00', series[1]])
})

it('takes label ink from the theme only when it is as readable as Pele’s default', () => {
  expect(inkVars({ fg: '#1b2433', bg: '#ffffff' })).toEqual({ '--pele-fg-on-light': '#1b2433', '--pele-fg-on-dark': '#ffffff' })
  expect(inkVars({ fg: '#eceff4', bg: '#2e3440' })).toEqual({ '--pele-fg-on-dark': '#eceff4' })
  expect(inkVars({ fg: '#3b2f45', bg: '#fdf7fb' })).toEqual({ '--pele-fg-on-dark': '#fdf7fb' })
})
