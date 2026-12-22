import { Check, Copy, Download, Share } from 'lucide-react'
import { useEffect, useState } from 'react'
import { downloadBlob, slugify } from '../lib/export'
import { useIsMobile } from '../lib/media'
import { diagramHash, LONG_LINK, shareUrl } from '../lib/share'
import type { Theme } from '../themes/types'
import { Button, Modal, Toggle } from './ui'

export function ShareDialog({ open, onOpenChange, title, source, theme }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  source: string
  theme: Theme
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Share a link" description="The diagram travels inside the link. Nothing is uploaded." className="w-[min(92vw,480px)]">
      <ShareForm title={title} source={source} theme={theme} />
    </Modal>
  )
}

/** Mounted only while the dialog is open, so each opening starts with a fresh link. */
function ShareForm({ title, source, theme }: { title: string; source: string; theme: Theme }) {
  const [withTheme, setWithTheme] = useState(true)
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState('')
  const [copied, setCopied] = useState(false)
  const isMobile = useIsMobile()

  // Built ahead of the click: browsers only allow copying and sharing right after one.
  useEffect(() => {
    let cancelled = false
    diagramHash({ title, source, theme: withTheme ? theme : undefined }).then(
      (hash) => !cancelled && (setUrl(shareUrl(hash)), setStatus('')),
      (e: Error) => !cancelled && (setUrl(''), setStatus(e.message)),
    )
    return () => {
      cancelled = true
    }
  }, [title, source, theme, withTheme])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setStatus('')
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setStatus('Clipboard unavailable. Select the link above and copy it.')
    }
  }

  const share = async () => {
    try {
      await navigator.share({ title, url })
    } catch (e) {
      // Dismissing the share sheet rejects with AbortError; that's not a failure.
      if ((e as Error).name !== 'AbortError') setStatus('Sharing failed. Copy the link instead.')
    }
  }

  return (
    <div className="grid gap-4 p-5">
      <Toggle label="Include my theme" checked={withTheme} onChange={(v) => { setWithTheme(v); setCopied(false) }} />
      <input
        readOnly
        value={url}
        onFocus={(e) => e.target.select()}
        aria-label="Share link"
        className="h-9 w-full min-w-0 rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
      />
      <div className="flex gap-2">
        <Button variant="primary" className="h-9 flex-1" onClick={copy} disabled={!url}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        {isMobile && typeof navigator.share === 'function' && (
          <Button className="h-9 flex-1" onClick={share} disabled={!url}><Share className="size-4" /> Share…</Button>
        )}
      </div>
      <p role="status" className="text-xs text-red-600 empty:hidden dark:text-red-400">{status}</p>
      {(url.length > LONG_LINK || (!url && status)) && (
        <div className="grid gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {url && <p>This link is {url.length.toLocaleString('en-US')} characters long. Some chat apps cut off long links, so a file may be safer.</p>}
          <Button size="sm" className="justify-self-start" onClick={() => downloadBlob(new Blob([source], { type: 'text/plain;charset=utf-8' }), slugify(title) + '.mmd')}>
            <Download className="size-3.5" /> Download .mmd
          </Button>
        </div>
      )}
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Anyone with the link can read the diagram, and it can’t be taken back. Later edits aren’t included, so copy a new link after changes.
      </p>
    </div>
  )
}
