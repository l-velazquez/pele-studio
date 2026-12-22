// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { Blob as NodeBlob } from 'node:buffer'
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TEMPLATES } from '../src/templates'
import { FONTS } from '../src/themes/fonts'
import { addTheme, parseTheme, readThemes, writeThemes } from '../src/themes/library'
import { DEFAULT_THEME, PRESETS } from '../src/themes/presets'
import { externalImageHosts } from '../src/lib/pele'
import { diagramHash, readShareHash, shareUrl, themeHash } from '../src/lib/share'

// jsdom's Blob has no stream(), which every browser with CompressionStream supports.
vi.stubGlobal('Blob', NodeBlob)

const encode = (value) => deflateRawSync(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
const docs = readFileSync('docs/formats.md', 'utf8')

describe('diagram links', () => {
  it('round-trips every template with its theme', async () => {
    for (const { name, source } of TEMPLATES) {
      expect(await readShareHash(await diagramHash({ title: name, source, theme: DEFAULT_THEME }))).toEqual({ kind: 'diagram', title: name, source, theme: DEFAULT_THEME })
    }
  })

  it('keeps reading links already published, including ones made by other tools', async () => {
    // Made by the Python example in docs/formats.md. If this fails, links people have shared are broken.
    expect(await readShareHash('#d=1.q1YqySzJSVWyUlByiSk1MEi1zAJTBgplpUo6CkrF-aVFyWDptJz88uSMxKISBZ-gmDwFBcdo58Q0iBaFmFIjM0PTWAVdXTsFp-gYJZf8vFSgYIqFcTKQTLOwjFGKVaoFAA')).toEqual({
      kind: 'diagram',
      title: 'Déjà vu',
      source: 'flowchart LR\n  A[Café ☕] --> B["Done 🎉"]',
    })
  })

  it('ignores punctuation that a chat app pulled into the link', async () => {
    const hash = await diagramHash({ title: 'T', source: 'pie\n "A": 1' })
    expect(await readShareHash(hash + ').')).toMatchObject({ title: 'T' })
  })

  it('explains links it cannot read', async () => {
    const hash = await diagramHash({ title: 'T', source: TEMPLATES[0].source, theme: DEFAULT_THEME })
    const damaged = /incomplete or damaged/
    await expect(readShareHash(hash.slice(0, -20))).rejects.toThrow(damaged)
    await expect(readShareHash('#d=')).rejects.toThrow(damaged)
    await expect(readShareHash('#d=1.' + encode('null'))).rejects.toThrow(damaged)
    await expect(readShareHash('#d=1.' + encode({ source: '  ' }))).rejects.toThrow(damaged)
    await expect(readShareHash('#d=1.' + encode({ source: 'pie', theme: { colors: {} } }))).rejects.toThrow(damaged)
    await expect(readShareHash('#d=2.anything')).rejects.toThrow(/newer version/)
    expect(await readShareHash('#section')).toBeNull()
  })

  it('refuses oversized content in both directions', async () => {
    await expect(diagramHash({ title: 'T', source: 'x'.repeat(50_001) })).rejects.toThrow(/too large/)
    // About 100 KB of link that would expand to 100 MB.
    await expect(readShareHash('#d=1.' + encode('"' + 'a'.repeat(100_000_000)))).rejects.toThrow(/damaged/)
  })

  it('builds a link on the current site', () => {
    expect(shareUrl('#d=1.x')).toBe(window.location.origin + '/#d=1.x')
  })
})

describe('theme links', () => {
  beforeEach(() => writeThemes([]))

  it('round-trips presets as themselves and edited ones as custom themes', async () => {
    for (const preset of PRESETS) expect(await readShareHash(await themeHash(preset))).toEqual({ kind: 'theme', theme: preset })
    const edited = { ...DEFAULT_THEME, radius: 20 }
    expect(await readShareHash(await themeHash(edited))).toEqual({ kind: 'theme', theme: parseTheme(edited) })
  })

  it('saves a shared theme without replacing one of the same name', () => {
    const mine = addTheme(DEFAULT_THEME)
    expect(addTheme(DEFAULT_THEME)).toEqual(mine)
    expect(addTheme({ ...DEFAULT_THEME, radius: 20 }).name).toBe(DEFAULT_THEME.name + ' (2)')
    expect(addTheme({ ...DEFAULT_THEME, radius: 21 }).name).toBe(DEFAULT_THEME.name + ' (3)')
    expect(readThemes()).toHaveLength(3)
    expect(readThemes()).toContainEqual(mine)
    const long = 'x'.repeat(60)
    addTheme({ ...DEFAULT_THEME, name: long })
    expect(addTheme({ ...DEFAULT_THEME, name: long, radius: 1 }).name).toHaveLength(60)
  })
})

describe('docs/formats.md', () => {
  it('matches what the app writes and accepts', async () => {
    const example = JSON.parse(/```json\n([\s\S]*?)```/.exec(docs)[1])
    expect(parseTheme(example)).toEqual(parseTheme(DEFAULT_THEME))
    const listed = /^Font IDs: (.*)$/m.exec(docs)[1].match(/[a-z-]+/g)
    expect(listed).toEqual(FONTS.map((f) => f.id))

    const hash = await diagramHash({ title: 'T', source: 'pie\n "A": 1', theme: DEFAULT_THEME })
    const written = JSON.parse(inflateRawSync(Buffer.from(hash.slice('#d=1.'.length), 'base64url')).toString())
    expect(Object.keys(written)).toEqual(['title', 'source', 'theme'])
    expect(written.theme).toEqual(example)
  })
})

it('names the sites a diagram would load images from', () => {
  const image = (url) => `flowchart LR\n  A@{ img: "${url}", label: "x", w: 60, h: 60 } --> B`
  expect(externalImageHosts(image('https://example.com/a.png?x=1&y=2'))).toEqual(['example.com'])
  expect(externalImageHosts('flowchart LR\n  A --> B')).toEqual([])
})
