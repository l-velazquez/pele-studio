// @vitest-environment jsdom
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ChartBuilder } from './ChartBuilder'
import { readChart } from '../lib/chart'

it('keeps the existing diagram until creation, then updates immediately and preserves rows', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const change = vi.fn()
  flushSync(() => root.render(<ChartBuilder initial={null} series={['#ff0000']} onChange={change} />))
  const click = (name: string) => flushSync(() => Array.from(host.querySelectorAll('button')).find(b => b.textContent === name)!.click())
  click('Bar')
  expect(change).not.toHaveBeenCalled()
  click('Create chart')
  const chart = readChart(change.mock.lastCall![0])!
  expect(chart.kind).toBe('bar')
  click('Line')
  expect(readChart(change.mock.lastCall![0])).toEqual({ ...chart, kind: 'line' })
  click('Add row')
  expect(change).toHaveBeenCalledTimes(2)
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('row 5')
  flushSync(() => root.unmount())
  host.remove()
})
