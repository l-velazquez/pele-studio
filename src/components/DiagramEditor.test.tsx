// @vitest-environment jsdom
import { createRef } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { EditorView } from '@codemirror/view'
import { expect, it } from 'vitest'
import { DiagramEditor, type EditorHandle } from './DiagramEditor'
import { errorHint } from '../lib/pele'

it('focuses the reported position and clamps stale error locations', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const ref = createRef<EditorHandle>()
  const source = 'flowchart LR\n  A[Start'
  const error = { line: 2, column: 3, message: 'Syntax error', code: 'syntax' }
  expect(errorHint(source, error)).toContain(']')
  flushSync(() => root.render(<DiagramEditor ref={ref} value={source} onChange={() => {}} error={error} />))
  try {
    ref.current!.jumpTo(error)
    const view = EditorView.findFromDOM(host.querySelector('.cm-content')!)!
    expect(view.hasFocus).toBe(true)
    expect(view.state.selection.main.head).toBe(source.indexOf('A['))
    ref.current!.jumpTo({ ...error, line: 99, column: 99 })
    expect(view.state.selection.main.head).toBe(source.length)
  } finally {
    flushSync(() => root.unmount())
    host.remove()
  }
})
