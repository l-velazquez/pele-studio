import { Download, ImageOff, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { downloadBlob, slugify } from '../lib/export'
import { externalImageHosts } from '../lib/pele'
import type { Shared } from '../lib/share'
import { useDiagram } from '../lib/use-diagram'
import type { Theme } from '../themes/types'
import logoUrl from '../../assets/icon.svg'
import logoDarkUrl from '../../assets/icon-dark.svg'
import { DiagramPreview } from './DiagramPreview'
import { Button } from './ui'

export type ShareState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; shared: Shared }

/** Covers the editor with what a share link contains. Nothing of the visitor's changes until they accept it. */
export function SharedView({
  state,
  source,
  theme,
  onAccept,
  onClose,
}: {
  state: ShareState
  /** The visitor's own diagram and theme: a shared theme is shown on theirs, and a diagram sent without a theme uses theirs. */
  source: string
  theme: Theme
  /** Rejects with a message to show if the content can't be saved. */
  onAccept: (shared: Shared) => Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [state.status])

  const shared = state.status === 'ready' ? state.shared : null
  const title =
    state.status === 'loading' ? 'Opening link…' : state.status === 'error' ? 'Can’t open this link' : state.shared.kind === 'theme' ? state.shared.theme.name : state.shared.title

  const accept = async () => {
    if (!shared) return
    setBusy(true)
    setError('')
    try {
      await onAccept(shared)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-white dark:bg-zinc-900" role="region" aria-label="Shared with you">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-zinc-200 px-3 py-3 md:px-5 dark:border-zinc-800">
        <img src={logoUrl} alt="Pele Studio" className="size-8 dark:hidden" />
        <img src={logoDarkUrl} alt="Pele Studio" className="hidden size-8 dark:block" />
        <div className="min-w-0 flex-1">
          <h1 ref={heading} tabIndex={-1} className="truncate text-sm font-semibold text-zinc-900 outline-none dark:text-zinc-100">{title}</h1>
          {shared && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {shared.kind === 'theme' ? 'Shared theme, shown on your diagram' : 'Shared diagram. Your own work stays as it is.'}
            </p>
          )}
        </div>
        <div className="flex gap-2 max-md:w-full max-md:[&>*]:h-10 max-md:[&>*]:flex-1">
          <Button onClick={onClose}>{shared?.kind === 'theme' ? 'Not now' : 'Go to my editor'}</Button>
          {shared?.kind === 'diagram' && (
            <Button
              aria-label="Download Mermaid file"
              onClick={() => downloadBlob(new Blob([shared.source], { type: 'text/plain;charset=utf-8' }), slugify(shared.title) + '.mmd')}
            >
              <Download className="size-4" /> .mmd
            </Button>
          )}
          {shared && (
            <Button variant="primary" onClick={accept} disabled={busy}>
              {shared.kind === 'theme' ? 'Save and use theme' : 'Edit a copy'}
            </Button>
          )}
        </div>
      </header>
      {error && <p role="alert" className="border-b border-red-200 bg-red-50 px-5 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      <main className="flex min-h-0 flex-1 flex-col">
        {state.status === 'loading' ? (
          <div className="canvas-dots grid flex-1 place-items-center"><Loader2 className="size-5 animate-spin text-zinc-400" /></div>
        ) : state.status === 'error' ? (
          <div className="canvas-dots grid flex-1 place-items-center p-6"><p role="alert" className="max-w-sm text-center text-sm text-zinc-600 dark:text-zinc-300">{state.message}</p></div>
        ) : state.shared.kind === 'theme' ? (
          <SharedCanvas source={source} theme={state.shared.theme} trusted />
        ) : (
          <SharedCanvas source={state.shared.source} theme={state.shared.theme ?? theme} />
        )}
      </main>
    </div>
  )
}

function SharedCanvas({ source, theme, trusted = false }: { source: string; theme: Theme; trusted?: boolean }) {
  // An image in a shared diagram could tell its host who opened the link, so it loads only on request.
  const hosts = useMemo(() => (trusted ? [] : externalImageHosts(source)), [source, trusted])
  const [allowed, setAllowed] = useState(false)
  const blocked = hosts.length > 0 && !allowed
  const { outcome, vars } = useDiagram(source, theme, { images: !blocked })
  const failed = outcome && !outcome.ok

  return (
    <>
      {blocked && (
        <div className="flex shrink-0 items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <ImageOff className="size-4 shrink-0" />
          <p className="min-w-0 flex-1">Images from {hosts.join(', ')} are hidden. Showing them, or editing a copy, contacts {hosts.length > 1 ? 'those sites' : 'that site'}.</p>
          <Button size="sm" onClick={() => setAllowed(true)}>Show images</Button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <DiagramPreview
          diagram={outcome?.ok ? outcome.result : null}
          error={null}
          vars={vars}
          padding={32}
          background={theme.colors.bg}
          fitKey={0}
          emptyHint={failed ? (trusted ? 'Fix the error in your diagram to preview this theme on it.' : 'This diagram has a syntax error. Edit a copy to fix it.') : ''}
        />
      </div>
    </>
  )
}
