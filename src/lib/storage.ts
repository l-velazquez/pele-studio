import { get, set, update } from 'idb-keyval'
import type { ExportOptions } from './export'
import type { Theme } from '../themes/types'

/** Source and theme are stored separately so switching themes never touches the diagram text. */
export interface StudioDoc {
  version: 1
  title: string
  source: string
  theme: Theme
  exportOptions: ExportOptions
}

const KEY = 'pele-studio:doc'

export async function loadDoc(): Promise<StudioDoc | null> {
  try {
    const doc = await get<StudioDoc>(KEY)
    return doc?.version === 1 ? doc : null
  } catch {
    return null
  }
}

export async function saveDoc(doc: StudioDoc): Promise<void> {
  try {
    await set(KEY, doc)
  } catch {
    // Private browsing or quota errors: autosave is best effort.
  }
}

const SET_ASIDE_KEY = 'pele-studio:set-aside'

/** Diagrams that were open when someone chose to edit a shared one, newest first. */
export async function loadSetAside(): Promise<StudioDoc[]> {
  try {
    return (await get<StudioDoc[]>(SET_ASIDE_KEY)) ?? []
  } catch {
    return []
  }
}

/** Applies a change to the stored list, which other tabs may also have changed. Rejects if it can't be saved. */
export async function updateSetAside(change: (docs: StudioDoc[]) => StudioDoc[]): Promise<StudioDoc[]> {
  let next: StudioDoc[] = []
  await update<StudioDoc[]>(SET_ASIDE_KEY, (docs) => (next = change(docs ?? [])))
  return next
}

export const sameDiagram = (a: StudioDoc, b: StudioDoc) =>
  a.source === b.source && a.title === b.title && JSON.stringify(a.theme) === JSON.stringify(b.theme)

/** Accepts plain Mermaid or Markdown containing a ```mermaid fence. */
export function extractMermaid(text: string): string {
  const fence = /^ *(`{3,})mermaid[^\n]*\n([\s\S]*?)^ *\1`*\s*$/m.exec(text)
  return (fence ? fence[2] : text).replace(/\r\n/g, '\n').trimEnd()
}

export function mermaidMarkdown(source: string): string {
  const longest = (source.match(/`+/g) ?? []).reduce((n, run) => Math.max(n, run.length), 2)
  const fence = '`'.repeat(longest + 1)
  return fence + 'mermaid\n' + source + (source.endsWith('\n') ? '' : '\n') + fence
}
