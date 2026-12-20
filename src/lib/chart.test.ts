import { describe, expect, it } from 'vitest'
import { render } from 'pele'
import { TEMPLATES } from '../templates'
import { chartError, chartSource, pastedRows, readChart } from './chart'

const pie = readChart(TEMPLATES.find(t => t.id === 'pie')!.source)!
describe('chart builder', () => {
  it.each(['pie', 'bar', 'line'] as const)('round-trips %s through real Mermaid', kind => {
    const chart = { ...pie, kind, rows: [{ label: 'New York', value: '1.25' }, { label: 'Paris', value: '5' }] }
    const source = chartSource(chart)
    expect(readChart(source)).toMatchObject({ kind, title: chart.title, rows: chart.rows })
    expect(render(source).svg).toContain('New York')
  })
  it('preserves showData and protects advanced syntax', () => {
    expect(readChart(chartSource({ ...pie, showData: true }))?.showData).toBe(true)
    expect(readChart(TEMPLATES.find(t => t.id === 'xychart')!.source)).toBeNull()
    expect(readChart(chartSource(pie) + '\n%% note')).toBeNull()
  })
  it('validates pasted values and duplicate labels', () => {
    const rows = pastedRows('Label\tValue\r\nA\t1\r\nB\t-2')!
    expect(rows).toHaveLength(2)
    expect(chartError({ ...pie, rows })).toBeTruthy()
    expect(chartError({ ...pie, kind: 'line', rows })).toBeUndefined()
    expect(chartError({ ...pie, rows: [rows[0], rows[0]] })).toBeTruthy()
    expect(pastedRows('Just a title')).toBeNull()
  })
})
