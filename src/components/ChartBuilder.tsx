import { ChartColumn, ChartLine, ChartPie, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { chartError, chartSource, pastedRows, type Chart, type Row } from '../lib/chart'
import { Button } from './ui'

const kinds = [
  { kind: 'pie', icon: ChartPie, name: 'Pie' },
  { kind: 'bar', icon: ChartColumn, name: 'Bar' },
  { kind: 'line', icon: ChartLine, name: 'Line' },
] as const

const sample: Chart = {
  kind: 'pie', title: 'Weekly activities',
  rows: [{ label: 'Work', value: '40' }, { label: 'Family', value: '25' }, { label: 'Exercise', value: '15' }, { label: 'Hobbies', value: '20' }],
}

export function ChartBuilder({ initial, series, onChange }: {
  initial: Chart | null
  series: string[]
  onChange: (source: string) => void
}) {
  const [chart, setChart] = useState(initial ?? sample)
  const [started, setStarted] = useState(!!initial)
  const error = chartError(chart)
  const update = (next: Chart) => {
    setChart(next)
    if (started && !chartError(next)) onChange(chartSource(next))
  }
  const edit = (index: number, patch: Partial<Row>) =>
    update({ ...chart, rows: chart.rows.map((row, i) => i === index ? { ...row, ...patch } : row) })
  const total = chart.rows.reduce((sum, r) => sum + Number(r.value), 0)

  return (
    <div className="chart-form h-full overflow-y-auto p-5 text-sm text-slate-100" onPaste={event => {
      const rows = pastedRows(event.clipboardData.getData('text/plain'))
      if (!rows) return
      event.preventDefault()
      update({ ...chart, rows })
    }}>
      {!started && <div className="mb-5 border-b border-white/10 pb-4">
        <p className="mb-3 text-xs text-slate-300">Creating this chart replaces the current diagram.</p>
        <Button variant="primary" className="w-full" disabled={!!error} onClick={() => { setStarted(true); onChange(chartSource(chart)) }}>Create chart</Button>
      </div>}
      <fieldset>
        <legend>Chart type</legend>
        <div className="grid grid-cols-3 gap-2">
          {kinds.map(({ kind, icon: Icon, name }) => (
            <button type="button" key={kind} aria-pressed={chart.kind === kind}
              className="flex flex-col items-center gap-1.5 rounded-lg border border-white/15 py-3 text-xs hover:bg-white/5 aria-pressed:border-violet-400 aria-pressed:bg-violet-400/15 aria-pressed:text-violet-200"
              onClick={() => update({ ...chart, kind })}>
              <Icon className="size-5" />{name}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="mt-5 block">Chart title
        <input className="mt-2" value={chart.title} placeholder="Optional title" onChange={e => update({ ...chart, title: e.target.value })} />
      </label>
      <div className="mt-6 mb-2 flex items-center justify-between">
        <h3 className="font-semibold">Data</h3>
        {chart.kind === 'pie' && !error && <span className="text-xs text-slate-300">Total {total.toLocaleString()}</span>}
      </div>
      <p className="mb-4 text-xs leading-5 text-slate-400">Paste two spreadsheet columns here to replace the rows.</p>
      <div className="chart-row mb-2 text-xs text-slate-300"><span>Label</span><span>Value</span></div>
      {chart.rows.map((row, i) => (
        <div className="chart-row mb-2" key={i}>
          <div className="relative">
            {chart.kind === 'pie' && <span className="absolute top-1/2 left-2.5 size-2.5 -translate-y-1/2 rounded-full" style={{ background: series[i % series.length] }} />}
            <input aria-label={`Label ${i + 1}`} style={{ paddingLeft: chart.kind === 'pie' ? 28 : 10 }} value={row.label} onChange={e => edit(i, { label: e.target.value })} />
          </div>
          <input aria-label={`Value ${i + 1}`} inputMode="decimal" value={row.value} onChange={e => edit(i, { value: e.target.value })} />
          <button type="button" aria-label={`Delete row ${i + 1}`} disabled={chart.rows.length <= 2} className="grid h-9 place-items-center rounded text-slate-400 hover:text-rose-300 disabled:opacity-30" onClick={() => update({ ...chart, rows: chart.rows.filter((_, j) => i !== j) })}>
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <button type="button" className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-white/25 py-2 text-xs font-medium text-violet-200 hover:bg-white/5"
        onClick={() => update({ ...chart, rows: [...chart.rows, { label: '', value: '' }] })}><Plus className="size-4" />Add row</button>
      {chart.kind === 'pie' && <label className="mt-4 flex items-center gap-2 text-xs"><input type="checkbox" checked={!!chart.showData} onChange={e => update({ ...chart, showData: e.target.checked })} />Show values in legend</label>}
      {error && <p role="alert" className="mt-3 text-xs text-amber-200">{error} {started && 'Preview and export use the last valid data.'}</p>}

    </div>
  )
}
