export type ChartKind = 'pie' | 'bar' | 'line'
export type Row = { label: string; value: string }
export type Chart = { kind: ChartKind; title: string; rows: Row[]; showData?: boolean }

export function chartError({ kind, title, rows }: Chart) {
  if (rows.length < 2) return 'Add at least two rows.'
  if (/["\r\n]/.test(title)) return 'Remove double quotes or line breaks from the title.'
  const labels = new Set<string>()
  for (const [i, row] of rows.entries()) {
    const label = row.label.trim()
    if (!label) return `Enter a label for row ${i + 1}.`
    if (/["\r\n]/.test(label) || (kind !== 'pie' && /[,[\]]/.test(label))) return `Simplify the punctuation in row ${i + 1}.`
    if (labels.has(label)) return `Use a different label for row ${i + 1}.`
    labels.add(label)
    if (!/^-?\d+(\.\d+)?$/.test(row.value) || !Number.isFinite(Number(row.value))) return `Enter a number for row ${i + 1}.`
    if (kind === 'pie' && Number(row.value) < 0) return 'Pie charts need nonnegative values.'
  }
  if (kind === 'pie' && !rows.some(r => Number(r.value) > 0)) return 'Enter at least one positive value.'
}

export function chartSource({ kind, title, rows, showData }: Chart) {
  const name = title.trim()
  if (kind === 'pie') {
    return [`pie${showData ? ' showData' : ''}${name ? ' title ' + name : ''}`, ...rows.map(r => `  "${r.label.trim()}" : ${r.value}`)].join('\n')
  }
  return ['xychart', ...(name ? [`  title "${name}"`] : []),
    `  x-axis [${rows.map(r => '"' + r.label.trim() + '"').join(', ')}]`,
    `  ${kind} [${rows.map(r => r.value).join(', ')}]`].join('\n')
}

// Only accept syntax the form can round-trip. Preserve complex diagrams in Code.
export function readChart(source: string): Chart | null {
  const [header, ...lines] = source.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const pie = /^pie( showData)?(?: title (.+))?$/.exec(header)
  const rows: Row[] = []
  let chart: Chart
  if (pie) {
    for (const line of lines) {
      const match = /^"([^"]+)"\s*:\s*(\S+)$/.exec(line)
      if (!match) return null
      rows.push({ label: match[1], value: match[2] })
    }
    chart = { kind: 'pie', title: pie[2] ?? '', showData: !!pie[1], rows }
  } else {
    if (header !== 'xychart') return null
    const title = /^title "([^"]*)"$/.exec(lines[0])
    if (title) lines.shift()
    const axis = /^x-axis \[(.+)\]$/.exec(lines[0])
    const series = /^(bar|line) \[(.+)\]$/.exec(lines[1])
    if (lines.length !== 2 || !axis || !series) return null
    const labels = axis[1].split(',').map(l => l.trim().replace(/^"([^"]*)"$/, '$1'))
    const values = series[2].split(',').map(v => v.trim())
    if (labels.length !== values.length) return null
    labels.forEach((label, i) => rows.push({ label, value: values[i] }))
    chart = { kind: series[1] === 'bar' ? 'bar' : 'line', title: title?.[1] ?? '', rows }
  }
  return chartError(chart) ? null : chart
}

export function pastedRows(text: string) {
  const rows = text.replace(/\r?\n$/, '').split(/\r?\n/).map(line => line.split('\t'))
  if (rows.length < 2 || rows.some(row => row.length !== 2)) return null
  if (/^(label|category|name)$/i.test(rows[0][0]) && /^value$/i.test(rows[0][1])) rows.shift()
  return rows.map(([label, value]) => ({ label: label.trim(), value: value.trim() }))
}
