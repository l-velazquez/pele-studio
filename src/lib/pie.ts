export type Slice = { name: string; index: number; color?: string }

function seriesIndex(element: Element | null) {
  const match = element?.getAttribute('fill')?.match(/--pele-series-(\d+)/)
  return match ? Number(match[1]) - 1 : -1
}

/**
 * Lists a pie's slices with the series each one uses, read from the legend.
 * Label colors are left to Pele: given the theme's palette as `pie1`–`pie8`
 * (see themeToConfig), it picks readable ink for each slice itself.
 */
export function pieSlices(svg: string): Slice[] {
  if (!svg.includes('class="pele pele-pie"')) return []
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const palette = new Map(Array.from((doc.documentElement.getAttribute('style') ?? '').matchAll(/--pele-series-(\d+):([^;]+)/g),
    m => [Number(m[1]) - 1, m[2].trim()]))
  const slices: Slice[] = []
  for (const item of doc.querySelectorAll('.pele-legend-item')) {
    const index = seriesIndex(item.querySelector('rect'))
    if (index >= 0) slices.push({ name: item.getAttribute('data-id') ?? '', index, color: palette.get(index) })
  }
  return slices
}
