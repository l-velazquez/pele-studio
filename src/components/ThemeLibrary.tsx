import { useEffect, useRef, useState } from 'react'
import { Check, Download, Link, Trash2 } from 'lucide-react'
import { downloadBlob, slugify } from '../lib/export'
import { shareUrl, themeHash } from '../lib/share'
import { parseTheme, readThemes, writeThemes } from '../themes/library'
import type { Theme } from '../themes/types'
import { Button, SectionLabel } from './ui'

export function ThemeLibrary({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  const [items, setItems] = useState<Theme[]>(() => {
    try { return readThemes() } catch { return [] }
  })
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)

  // Built ahead of the click: browsers only allow copying right after one.
  const [links, setLinks] = useState<Record<string, string>>({})
  const [copiedId, setCopiedId] = useState('')
  useEffect(() => {
    let cancelled = false
    Promise.all(items.map(async item => [item.id, shareUrl(await themeHash(item))]))
      .then(entries => !cancelled && setLinks(Object.fromEntries(entries)), () => {})
    return () => { cancelled = true }
  }, [items])

  async function copyLink(item: Theme) {
    const link = links[item.id]
    if (!link) return setMessage('Share links need a newer browser. Export the theme as JSON instead.')
    try {
      await navigator.clipboard.writeText(link)
      setCopiedId(item.id)
      setTimeout(() => setCopiedId(''), 1600)
      setMessage('Link to “' + item.name + '” copied')
    } catch {
      window.prompt('Copy this link to share “' + item.name + '”:', link)
    }
  }

  function update(item: Theme, remove = false) {
    try {
      const current = readThemes()
      const existing = current.find(t => t.id === item.id)
      if (existing && !window.confirm((remove ? 'Delete' : 'Replace') + ' “' + existing.name + '”?')) return
      const next = current.filter(t => t.id !== item.id)
      if (!remove) next.unshift(item)
      writeThemes(next)
      setItems(next)
      if (!remove) {
        onChange(item)
        setName('')
      }
      setMessage(remove ? 'Theme deleted' : 'Saved in this browser')
    } catch {
      setMessage('Cannot update themes. Check browser storage permissions and available space.')
    }
  }

  async function importTheme(file: File) {
    try {
      if (file.size > 65536) throw new Error()
      update(parseTheme(JSON.parse(await file.text())))
    } catch {
      setMessage('Choose a valid Pele Studio theme JSON file under 64 KB.')
    }
  }

  return (
    <section>
      <SectionLabel action={<Button size="sm" variant="ghost" onClick={() => input.current?.click()}>Import JSON</Button>}>My themes</SectionLabel>
      <input hidden type="file" accept=".json,application/json" ref={input} onChange={e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void importTheme(file)
      }} />
      <form className="flex gap-2" onSubmit={e => {
        e.preventDefault()
        if (name.trim()) update(parseTheme({ ...theme, name }))
      }}>
        <input aria-label="Theme name" placeholder="Theme name" maxLength={60} className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-transparent px-2 text-xs dark:border-zinc-700" value={name} onChange={e => setName(e.target.value)} />
        <Button type="submit" disabled={!name.trim()}>Save theme</Button>
      </form>
      <p role="status" className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{message}</p>
      {items.map(item => (
        <div key={item.id} className="mt-2 flex items-center">
          <button className="flex min-w-0 flex-1 items-center gap-2 text-xs hover:underline aria-pressed:text-violet-500" aria-pressed={JSON.stringify(item) === JSON.stringify(theme)} onClick={() => onChange(item)}>
            <span className="flex h-5 w-12 shrink-0 overflow-hidden rounded ring-1 ring-zinc-500/20">
              {[item.colors.bg, item.colors.fg, item.colors.accent, ...item.series.slice(0, 3)].map((color, i) => <span key={i} className="flex-1" style={{ backgroundColor: color }} />)}
            </span>
            <span className="truncate">{item.name}</span>
          </button>
          <Button variant="ghost" size="icon" aria-label={'Copy link to ' + item.name} title="Copy link" onClick={() => void copyLink(item)}>{copiedId === item.id ? <Check className="size-4 text-emerald-600 dark:text-emerald-400" /> : <Link className="size-4" />}</Button>
          <Button variant="ghost" size="icon" aria-label={'Export ' + item.name + ' as JSON'} title="Export JSON" onClick={() => downloadBlob(new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' }), slugify(item.name) + '.json')}><Download className="size-4" /></Button>
          <Button variant="ghost" size="icon" aria-label={'Delete ' + item.name} onClick={() => update(item, true)}><Trash2 className="size-4" /></Button>
        </div>
      ))}
    </section>
  )
}
