import type { StudioDoc } from '../lib/storage'
import { Button } from './ui'

/** Offers the way back to work that was open before someone edited a shared diagram. */
export function SetAsideBar({ docs, onSwitch, onDelete }: { docs: StudioDoc[]; onSwitch: (doc: StudioDoc) => void; onDelete: (doc: StudioDoc) => void }) {
  const [doc, ...rest] = docs
  if (!doc) return null
  const title = doc.title.trim() || 'Untitled diagram'
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-violet-200 bg-violet-50 py-1 pr-2 pl-3 text-xs text-violet-950 md:pr-4 md:pl-5 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-100">
      <p className="min-w-0 flex-1 truncate">
        Your diagram “{title}” is set aside in this browser{rest.length > 0 && ` with ${rest.length} more`}.
      </p>
      <Button size="sm" variant="ghost" className="text-violet-700 dark:text-violet-300" onClick={() => onSwitch(doc)}>Switch to it</Button>
      <Button size="sm" variant="ghost" onClick={() => window.confirm(`Delete “${title}”? This can’t be undone.`) && onDelete(doc)}>Delete</Button>
    </div>
  )
}
