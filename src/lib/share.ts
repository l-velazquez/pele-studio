import { parseTheme } from '../themes/library'
import { PRESETS } from '../themes/presets'
import type { Theme } from '../themes/types'

/**
 * Share links hold their content in the URL fragment, which browsers never send to a server.
 * The format is public (docs/formats.md) and links must keep working, so any incompatible
 * change needs a new VERSION and the old one must stay readable.
 */
const VERSION = 1
/** Pele rejects longer sources. */
const MAX_SOURCE = 50_000
const MAX_TITLE = 200
/** Decompression stops here, so a tiny link can't expand to fill memory. */
const MAX_JSON_BYTES = 512 * 1024

/** Some chat apps cut off or refuse messages beyond about this many characters. */
export const LONG_LINK = 2000

export interface SharedDiagram {
  kind: 'diagram'
  title: string
  source: string
  /** Absent when the sender left their theme out. */
  theme?: Theme
}

export interface SharedTheme {
  kind: 'theme'
  theme: Theme
}

export type Shared = SharedDiagram | SharedTheme

/** An error whose message is written for the person opening or creating the link. */
export class ShareError extends Error {}

export const isShareHash = (hash: string) => /^#[dt]=/.test(hash)

export async function diagramHash({ title, source, theme }: Omit<SharedDiagram, 'kind'>): Promise<string> {
  if (source.length > MAX_SOURCE) throw new ShareError('This diagram is too large for a link. Share the .mmd file instead.')
  return `#d=${VERSION}.${await pack({ title: title.trim().slice(0, MAX_TITLE), source, theme: theme && themeJson(theme) })}`
}

export async function themeHash(theme: Theme): Promise<string> {
  return `#t=${VERSION}.${await pack(themeJson(theme))}`
}

export function shareUrl(hash: string): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href + hash
}

/** Reads a link's fragment. Returns null when it isn't a share link; throws ShareError when it can't be read. */
export async function readShareHash(hash: string): Promise<Shared | null> {
  if (!isShareHash(hash)) return null
  // Not anchored at the end: chat apps sometimes pull trailing punctuation into a link.
  const match = /^#([dt])=(\d+)\.([\w-]+)/.exec(hash)
  if (match && Number(match[2]) > VERSION) throw new ShareError('This link was made with a newer version of Pele Studio.')
  try {
    if (!match || Number(match[2]) !== VERSION) throw new Error('Malformed link')
    const data = await unpack(match[3])
    return match[1] === 't' ? { kind: 'theme', theme: sharedTheme(data) } : sharedDiagram(data)
  } catch (cause) {
    if (cause instanceof ShareError) throw cause
    throw new ShareError('This link is incomplete or damaged. Ask for it to be sent again.', { cause })
  }
}

function sharedDiagram(data: unknown): SharedDiagram {
  const { title, source, theme } = data as Record<string, unknown>
  if (typeof source !== 'string' || !source.trim() || source.length > MAX_SOURCE) throw new Error('Invalid diagram')
  return {
    kind: 'diagram',
    title: (typeof title === 'string' && title.trim().slice(0, MAX_TITLE)) || 'Shared diagram',
    source,
    ...(theme ? { theme: sharedTheme(theme) } : {}),
  }
}

/** An untouched preset gets its own id back, so the design panel shows it as selected. */
function sharedTheme(data: unknown): Theme {
  const theme = parseTheme(data)
  return PRESETS.find((p) => JSON.stringify(parseTheme(p)) === JSON.stringify(theme)) ?? theme
}

function themeJson(theme: Theme): Omit<Theme, 'id'> {
  const { id: _, ...rest } = theme
  return rest
}

const compressionSupported = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'
const UNSUPPORTED = 'Share links need a newer browser. Update this one or try another.'

async function pack(value: unknown): Promise<string> {
  if (!compressionSupported()) throw new ShareError(UNSUPPORTED)
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function unpack(text: string): Promise<unknown> {
  if (!compressionSupported()) throw new ShareError(UNSUPPORTED)
  const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let json = ''
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_JSON_BYTES) {
      void reader.cancel()
      throw new Error('Too large')
    }
    json += decoder.decode(value, { stream: true })
  }
  return JSON.parse(json + decoder.decode())
}
