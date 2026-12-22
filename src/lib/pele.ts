import { PeleError, render, type RenderOptions, type RenderResult } from 'pele'

export interface DiagramError {
  message: string
  /** 1-based; 0 when unknown. */
  line: number
  column: number
  code: string
}

export type RenderOutcome = { ok: true; result: RenderResult } | { ok: false; error: DiagramError }

export function toDiagramError(err: unknown): DiagramError {
  if (err instanceof PeleError) {
    return { message: err.message, line: err.line, column: err.column, code: err.code }
  }
  return { message: err instanceof Error ? err.message : String(err), line: 0, column: 0, code: 'unknown' }
}

export function renderDiagram(source: string, options: RenderOptions = {}): RenderOutcome {
  try {
    return { ok: true, result: render(source, { idPrefix: 'd', ...options }) }
  } catch (err) {
    return { ok: false, error: toDiagramError(err) }
  }
}

/** Other sites that rendering this diagram would load images from. */
export function externalImageHosts(source: string): string[] {
  const outcome = renderDiagram(source)
  if (!outcome.ok) return []
  const hosts = [...outcome.result.svg.matchAll(/<image\b[^>]*?\shref="([^"]*)"/g)].flatMap(([, href]) => {
    try {
      const url = new URL(href.replaceAll('&amp;', '&'), window.location.href)
      return url.origin === window.location.origin ? [] : [url.host]
    } catch {
      return []
    }
  })
  return [...new Set(hosts)]
}

/** Pele's base text size when `fontSize` is not given. */
export const PELE_FONT_SIZE = 16

/**
 * Lays the diagram out at `options.fontSize`, then scales it to fit the footprint of a
 * default-size render. Shapes still grow to fit their labels, but the diagram as a whole
 * keeps its size, so the text reads larger relative to everything else.
 */
export function renderKeepingSize(source: string, options: RenderOptions = {}): RenderOutcome {
  const outcome = renderDiagram(source, options)
  if (!outcome.ok || options.fontSize === undefined || options.fontSize === PELE_FONT_SIZE) return outcome
  const reference = renderDiagram(source, { ...options, fontSize: undefined })
  if (!reference.ok) return outcome
  const { result } = outcome
  const scale = Math.min(reference.result.width / result.width, reference.result.height / result.height)
  return { ok: true, result: { ...result, ...scaleSvg(result.svg, scale) } }
}

/** Wraps the root's content in a scale transform and resizes the root to match. */
export function scaleSvg(svg: string, scale: number): { svg: string; width: number; height: number } {
  const open = /^<svg\b[^>]*>/.exec(svg)
  const viewBox = open && /\sviewBox="([^"]*)"/.exec(open[0])
  if (!open || !viewBox) throw new Error('Expected an SVG root with a viewBox')
  const [x, y, w, h] = viewBox[1].split(/[\s,]+/).map((n) => Number(n) * scale)
  const round = (n: number) => Math.round(n * 100) / 100
  const width = round(w)
  const height = round(h)
  const root = open[0]
    .replace(viewBox[0], ` viewBox="${round(x)} ${round(y)} ${width} ${height}"`)
    .replace(/\swidth="[^"]*"/, ` width="${width}"`)
    .replace(/\sheight="[^"]*"/, ` height="${height}"`)
  const end = svg.lastIndexOf('</svg>')
  return { svg: `${root}<g transform="scale(${scale})">${svg.slice(open[0].length, end)}</g></svg>`, width, height }
}

export function errorHint(source: string, error: DiagramError): string {
  if (/^\s*`{3,}mermaid/i.test(source)) return 'Remove the Markdown fences and keep just the Mermaid code.'
  if (error.code === 'unsupported-diagram') return 'Start with a diagram type such as flowchart LR, sequenceDiagram or pie.'
  if (error.code === 'limit') return 'Split this diagram into smaller diagrams.'
  const lines = source.split('\n')
  const line = lines[Math.max(0, error.line - 1)] ?? ''
  if ((line.match(/"/g) ?? []).length % 2) return 'Check for a missing closing quote around the label.'
  if (/^\s*pie\b/im.test(source)) return 'Use a quoted label and a number on each row, like "Books": 12.'
  if (/^\s*sequenceDiagram\b/im.test(source)) return 'Check the arrow and message separator, as in Alice->>Bob: Hello.'
  if (/^\s*(flowchart|graph)\b/im.test(source)) {
    if (line.includes('[') && !line.includes(']')) return 'Close the node label with ] as in A[Start].'
    return 'Check brackets and arrows near the error. Try A["Start"] --> B["End"].'
  }
  return 'Check the highlighted line and the line above for missing punctuation.'
}
