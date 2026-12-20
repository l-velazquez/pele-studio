import { expect, it } from 'vitest'
import { extractMermaid, mermaidMarkdown } from './storage'

it('wraps Mermaid in a Markdown block without adding extra blank lines', () => {
  const source = 'flowchart LR\n  A --> B'
  expect(mermaidMarkdown(source)).toBe('```mermaid\n' + source + '\n```')
  expect(mermaidMarkdown(source + '\n')).toBe(mermaidMarkdown(source))
})

it('round-trips a diagram containing backticks inside a note', () => {
  const source = 'flowchart TD\n  A["```"] --> B'
  expect(extractMermaid('# Note\n' + mermaidMarkdown(source) + '\nMore text')).toBe(source)
})
