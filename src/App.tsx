import { flushSync } from 'react-dom'
import { errorHint } from './lib/pele'
import { pieSlices } from './lib/pie'
import { cn } from './lib/cn'
import { AlertTriangle, BookOpen, ChartColumn, Code2, Download, Eye, EyeOff, FileUp, LayoutTemplate, Link, Palette } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChartBuilder } from './components/ChartBuilder'
import { readChart } from './lib/chart'
import { DiagramEditor, type EditorHandle } from './components/DiagramEditor'
import { DiagramPreview, type PreviewDiagram } from './components/DiagramPreview'
import { ExportDialog } from './components/ExportDialog'
import { MobileMenu } from './components/MobileMenu'
import { PeekSplit } from './components/PeekSplit'
import { SetAsideBar } from './components/SetAsideBar'
import { SharedView, type ShareState } from './components/SharedView'
import { ShareDialog } from './components/ShareDialog'
import { TemplateGallery } from './components/TemplateGallery'
import { ThemePanel } from './components/ThemePanel'
import { AppearanceMenu, Button, Tip, TooltipProvider } from './components/ui'
import { useAppearance } from './lib/appearance'
import { backgroundColor, type ExportOptions } from './lib/export'
import { useCodePeek, useFitsOnePanel, useIsMobile } from './lib/media'
import { isShareHash, readShareHash, type Shared } from './lib/share'
import { extractMermaid, loadDoc, loadSetAside, sameDiagram, saveDoc, updateSetAside, type StudioDoc } from './lib/storage'
import { useDiagram } from './lib/use-diagram'
import { DEFAULT_SOURCE } from './templates'
import { addTheme } from './themes/library'
import { DEFAULT_THEME } from './themes/presets'
import { DEFAULT_FONT_SIZE, type Theme } from './themes/types'
import logoUrl from '../assets/icon.svg'
import logoDarkUrl from '../assets/icon-dark.svg'

const REPO_URL = 'https://github.com/l-velazquez/pele-studio'

type MobileTab = 'code' | 'preview' | 'design'

const MOBILE_TABS: { id: MobileTab; label: string; icon: typeof Code2 }[] = [
  { id: 'code', label: 'Edit', icon: Code2 },
  { id: 'preview', label: 'Preview', icon: Eye },
  { id: 'design', label: 'Design', icon: Palette },
]

const DEFAULT_EXPORT: ExportOptions = { padding: 32, background: 'theme', customBackground: '#ffffff', embedFonts: true }

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

export default function App() {
  const [previousDiagram, setPreviousDiagram] = useState<string | null>(null)
  const [builder, setBuilder] = useState(false)
  const [documentVersion, setDocumentVersion] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [appearance, setAppearance] = useAppearance()
  const [title, setTitle] = useState('Untitled diagram')
  const [source, setSource] = useState(DEFAULT_SOURCE)
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME)
  const [exportOptions, setExportOptions] = useState<ExportOptions>(DEFAULT_EXPORT)
  const [fitKey, setFitKey] = useState(0)
  const [exportOpen, setExportOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  /** What a share link in the address bar contains; covers the editor while set. */
  const [shareState, setShareState] = useState<ShareState | null>(() => (isShareHash(window.location.hash) ? { status: 'loading' } : null))
  const covered = shareState !== null
  const [setAside, setSetAside] = useState<StudioDoc[]>([])
  /** Remounts the design panel after a theme is saved from outside it. */
  const [themesVersion, setThemesVersion] = useState(0)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [showCode, setShowCode] = useState(true)
  const [showDesign, setShowDesign] = useState(() => window.innerWidth >= 1100)
  const [dragging, setDragging] = useState(false)
  const isMobile = useIsMobile()
  const [mobileTab, setMobileTab] = useState<MobileTab>('preview')
  const onePanel = useFitsOnePanel()
  const [peek, setPeek] = useCodePeek()

  // Switching between the phone and desktop layouts (e.g. rotating a phone) changes the canvas
  // shape entirely, so re-fit rather than keep a pan/zoom chosen for the other layout.
  const layoutRef = useRef(isMobile)
  useEffect(() => {
    if (layoutRef.current === isMobile) return
    layoutRef.current = isMobile
    setFitKey((k) => k + 1)
  }, [isMobile])

  const toggleCode = () => {
    if (!showCode && onePanel) setShowDesign(false)
    setShowCode(!showCode)
  }
  const toggleDesign = () => {
    if (!showDesign && onePanel) setShowCode(false)
    setShowDesign(!showDesign)
  }
  const fileInput = useRef<HTMLInputElement>(null)
  /** Source text whose first successful render should re-fit the preview. */
  const pendingFit = useRef<string | null>(null)

  const openDoc = (doc: StudioDoc) => {
    setPreviousDiagram(null)
    setDocumentVersion((v) => v + 1)
    setMobileTab('preview')
    pendingFit.current = doc.source
    setTitle(doc.title)
    setSource(doc.source)
    setBuilder(!!readChart(doc.source))
    // Docs saved before font size existed lack these fields.
    setTheme({ ...doc.theme, fontSize: doc.theme.fontSize ?? DEFAULT_FONT_SIZE, keepSize: doc.theme.keepSize ?? true })
    setExportOptions({ ...DEFAULT_EXPORT, ...doc.exportOptions })
  }

  // Restore the last session.
  useEffect(() => {
    loadDoc().then((doc) => {
      if (doc) openDoc(doc)
      setLoaded(true)
    })
    loadSetAside().then(setSetAside)
  }, [])

  // Memoized so the debounce only restarts on real edits; a fresh object every render kept it firing forever.
  const doc = useMemo(() => ({ title, source, theme, exportOptions }), [title, source, theme, exportOptions])
  const debouncedDoc = useDebounced(doc, 400)
  useEffect(() => {
    // Until the debounce catches up after a restore, debouncedDoc still holds the pre-restore default.
    if (loaded && debouncedDoc === doc) saveDoc({ version: 1, ...debouncedDoc })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedDoc, loaded])

  // Open share links, including one pasted into the address bar while the editor is already open.
  useEffect(() => {
    const open = async () => {
      const { hash } = window.location
      if (!isShareHash(hash)) return setShareState(null)
      setExportOpen(false)
      setShareOpen(false)
      setTemplatesOpen(false)
      setShareState({ status: 'loading' })
      const next: ShareState | null = await readShareHash(hash).then(
        (shared) => shared && { status: 'ready', shared },
        (e: Error) => ({ status: 'error', message: e.message }),
      )
      if (window.location.hash === hash) setShareState(next)
    }
    void open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])

  /**
   * A link usually opens in a new tab while the editor is open in another, so by the time it is
   * closed the saved diagram can be newer than the one this tab loaded.
   */
  const openedOnLink = useRef(covered)
  const currentDoc = async (): Promise<StudioDoc> => (openedOnLink.current ? await loadDoc() : null) ?? { version: 1, ...doc }

  const uncover = () => {
    openedOnLink.current = false
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    setShareState(null)
  }

  const closeShared = async () => {
    if (openedOnLink.current) openDoc(await currentDoc())
    uncover()
  }

  const changeSetAside = async (change: (docs: StudioDoc[]) => StudioDoc[]) => {
    try {
      setSetAside(await updateSetAside(change))
    } catch {
      // Storage is unavailable (e.g. private browsing): keep them for as long as this tab is open.
      setSetAside(change)
    }
  }

  const acceptShared = async (shared: Shared) => {
    const current = await currentDoc()
    if (shared.kind === 'theme') {
      let theme: Theme
      try {
        theme = addTheme(shared.theme)
      } catch {
        throw new Error('Cannot save this theme. Check browser storage permissions and available space.')
      }
      setThemesVersion((v) => v + 1)
      openDoc({ ...current, theme })
    } else {
      const next: StudioDoc = { ...current, title: shared.title, source: shared.source, theme: shared.theme ?? current.theme }
      const untouched = current.source === DEFAULT_SOURCE && JSON.stringify(current.theme) === JSON.stringify(DEFAULT_THEME)
      if (current.source.trim() && !untouched && !sameDiagram(current, next)) {
        await changeSetAside((docs) => [current, ...docs.filter((d) => !sameDiagram(d, current))])
      }
      openDoc(next)
    }
    uncover()
  }

  /** Swaps the open diagram with one set aside, so neither is lost. */
  const switchTo = async (target: StudioDoc) => {
    const current: StudioDoc = { version: 1, ...doc }
    await changeSetAside((docs) => {
      const rest = docs.filter((d) => !sameDiagram(d, target) && !sameDiagram(d, current))
      return current.source.trim() ? [...rest, current] : rest
    })
    openDoc(target)
  }

  const renderSource = useDebounced(source, 80)
  const { font, config, outcome, vars } = useDiagram(renderSource, theme)

  const lastGood = useRef<PreviewDiagram | null>(null)
  if (outcome?.ok) lastGood.current = { svg: outcome.result.svg, width: outcome.result.width, height: outcome.result.height }
  const diagram = renderSource.trim() ? lastGood.current : null
  const error = source === renderSource && outcome && !outcome.ok && renderSource.trim() ? outcome.error : null
  const editor = useRef<EditorHandle>(null)
  const hint = error ? errorHint(source, error) : ''
  function jumpToError() {
    if (!error) return
    flushSync(() => {
      setBuilder(false)
      setShowCode(true)
      if (onePanel) setShowDesign(false)
      setMobileTab('code')
    })
    editor.current?.jumpTo(error)
  }


  useEffect(() => {
    if (outcome?.ok && pendingFit.current === renderSource) {
      pendingFit.current = null
      setFitKey((k) => k + 1)
    }
  }, [outcome, renderSource])

  const slices = useMemo(() => pieSlices(diagram?.svg ?? ''), [diagram?.svg])
  const background = backgroundColor(theme, exportOptions)

  const replaceSource = (text: string, name?: string) => {
    setPreviousDiagram(null)
    setDocumentVersion(v => v + 1)
    setBuilder(!!readChart(text))
    pendingFit.current = text
    setSource(text)
    if (name) setTitle(name)
    setMobileTab('preview')
  }

  const importFile = async (file: File) => {
    replaceSource(extractMermaid(await file.text()), file.name.replace(/\.(mmd|mermaid|md|txt)$/i, ''))
  }

  useEffect(() => {
    if (covered) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (e.key === 'e' || (e.key === 's' && !e.shiftKey)) {
        e.preventDefault()
        setExportOpen(true)
      } else if (e.key === 'o') {
        e.preventDefault()
        fileInput.current?.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [covered])

  return (
    <TooltipProvider>
      <div
        className="flex h-full flex-col"
        inert={covered}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setDragging(true)
          }
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const file = e.dataTransfer.files[0]
          if (file) importFile(file)
        }}
      >
        <header className="flex h-15 md:px-5 shrink-0 items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 max-md:gap-1 max-md:pr-1.5">
          <div className="flex shrink-0 items-center gap-2 pr-2 max-md:pr-0">
            <img src={logoUrl} alt="" className="size-8 dark:hidden" />
            <img src={logoDarkUrl} alt="" className="hidden size-8 dark:block" />
            <span className="text-base font-bold tracking-tight max-md:sr-only">Pele Studio</span>
          </div>
          <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-700 max-md:hidden" />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-56 min-w-0 rounded-md px-2 py-1 text-[13px] text-zinc-700 dark:text-zinc-300 outline-none hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-zinc-100 dark:focus:bg-zinc-800 max-md:w-auto max-md:flex-1 max-md:font-medium"
            aria-label="Diagram title"
            spellCheck={false}
          />
          {isMobile ? (
            <>
              <Button variant="primary" size="icon" className="size-9 shrink-0" onClick={() => setExportOpen(true)} disabled={!source.trim()} aria-label="Export">
                <Download className="size-4" />
              </Button>
              <MobileMenu
                appearance={appearance}
                onAppearanceChange={setAppearance}
                onTemplates={() => setTemplatesOpen(true)}
                onImport={() => fileInput.current?.click()}
                onShare={source.trim() ? () => setShareOpen(true) : undefined}
                repoUrl={REPO_URL}
              />
            </>
          ) : (
            <>
              <div className="flex-1" />
              <Tip label="About Pele Studio and diagram guides">
                <a
                  href={`${import.meta.env.BASE_URL}about/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="About Pele Studio and diagram guides (opens in a new tab)"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                >
                  <BookOpen className="size-4" aria-hidden />
                </a>
              </Tip>
              <Tip label="View source on GitHub">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub repository"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                >
                  <svg viewBox="0 0 16 16" fill="currentColor" className="size-4" aria-hidden>
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                  </svg>
                </a>
              </Tip>
              <AppearanceMenu value={appearance} onChange={setAppearance} />
              <Tip label="Toggle editor panel">
                <Button variant="ghost" size="icon" onClick={toggleCode} aria-label="Editor panel" aria-pressed={showCode} className={cn(showCode && 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100')}>
                  <Code2 className="size-4" />
                </Button>
              </Tip>
              <Tip label="Toggle design panel">
                <Button variant="ghost" size="icon" onClick={toggleDesign} aria-label="Design panel" aria-pressed={showDesign} className={cn(showDesign && 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100')}>
                  <Palette className="size-4" />
                </Button>
              </Tip>
              <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-700" />
              <Button onClick={() => setTemplatesOpen(true)}>
                <LayoutTemplate className="size-4" /> <span className="max-lg:sr-only">Templates</span>
              </Button>
              <Tip label="Open .mmd or .md (⌘O)">
                <Button onClick={() => fileInput.current?.click()}>
                  <FileUp className="size-4" /> <span className="max-lg:sr-only">Import</span>
                </Button>
              </Tip>
              <Tip label="Copy a link to this diagram">
                <Button onClick={() => setShareOpen(true)} disabled={!source.trim()}>
                  <Link className="size-4" /> Share
                </Button>
              </Tip>
              <Tip label="Export (⌘E)">
                <Button variant="primary" onClick={() => setExportOpen(true)} disabled={!source.trim()}>
                  <Download className="size-4" /> Export
                </Button>
              </Tip>
            </>
          )}
          <input
            ref={fileInput}
            type="file"
            accept=".mmd,.mermaid,.md,.txt,text/plain,text/markdown"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) importFile(file)
              e.target.value = ''
            }}
          />
        </header>

        <SetAsideBar docs={setAside} onSwitch={switchTo} onDelete={(target) => changeSetAside((docs) => docs.filter((d) => !sameDiagram(d, target)))} />

        <main className="relative flex min-h-0 flex-1">
          {(isMobile || showCode) && (
            <aside
              className={cn(
                'source-pane flex flex-col',
                isMobile ? 'absolute inset-0 z-10' : 'w-[clamp(320px,28vw,440px)] min-w-[280px] shrink-0 border-r border-zinc-200 dark:border-zinc-800',
                isMobile && mobileTab !== 'code' && 'hidden',
              )}
            >
              <div className="flex h-13 shrink-0 items-center justify-between border-b border-white/10 px-5">
                <div className="flex gap-1 rounded-lg bg-black/20 p-1 text-xs font-medium text-slate-300">
                  <button type="button" aria-pressed={builder} className="flex items-center gap-2 rounded-md px-3 py-1.5 aria-pressed:bg-violet-500/30 aria-pressed:text-white" onClick={() => setBuilder(true)}><ChartColumn className="size-4" />Chart</button>
                  <button type="button" aria-pressed={!builder} className="flex items-center gap-2 rounded-md px-3 py-1.5 aria-pressed:bg-violet-500/30 aria-pressed:text-white" onClick={() => setBuilder(false)}><Code2 className="size-4" />Code</button>
                </div>
                <div className="flex items-center gap-1.5">
                  {!builder && outcome?.ok && !isMobile && <span className="rounded-md bg-white/10 px-2 py-1 font-mono text-[11px] text-zinc-300">{outcome.result.type}</span>}
                  {isMobile && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-mr-2 size-8"
                      onClick={() => setPeek({ ...peek, open: !peek.open })}
                      aria-label={peek.open ? 'Hide preview' : 'Show preview'}
                      aria-pressed={peek.open}
                    >
                      {peek.open ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </Button>
                  )}
                </div>
              </div>
              <PeekSplit
                // Mounted only while the Code tab is visible: a hidden (zero-size) preview can't fit itself.
                open={isMobile && peek.open && mobileTab === 'code'}
                size={peek.size}
                onSizeChange={(size) => setPeek({ ...peek, size })}
                preview={
                  <DiagramPreview
                    compact
                    diagram={diagram}
                    error={error}
                    vars={vars}
                    padding={exportOptions.padding}
                    background={background}
                    fitKey={fitKey}
                    emptyHint="Your diagram appears here"
                  />
                }
              >
                {loaded && (builder ? (
                  <ChartBuilder key={documentVersion} initial={readChart(source)} series={theme.series} onChange={text => {
                    if (!readChart(source)) setPreviousDiagram(source)
                    pendingFit.current = text
                    setSource(text)
                  }} />
                ) : <DiagramEditor ref={editor} value={source} onChange={setSource} error={error} />)}
              </PeekSplit>
              <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-xs text-slate-300">
                <span className="flex items-center gap-2"><span className={cn('size-1.5 rounded-full', error ? 'bg-red-400' : outcome?.ok ? 'bg-emerald-400' : 'bg-slate-400')} />
                  {error ? 'Syntax error' : outcome?.ok ? 'Rendered' : 'Waiting for input'}
                </span>
                {previousDiagram !== null && builder && (
                  <button className="text-violet-200 hover:underline" onClick={() => replaceSource(previousDiagram)}>Restore previous diagram</button>
                )}
                {!builder && <span>{source.split('\n').length} {source.includes('\n') ? 'lines' : 'line'}</span>}
              </div>
              {isMobile && error && (
                <div role="alert" className="flex shrink-0 items-start gap-2 border-t border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs text-red-700 dark:text-red-300">
                  <AlertTriangle className="mt-px size-3.5 shrink-0" />
                  <button className="text-left" onClick={jumpToError}>
                    <span className="line-clamp-2">
                    {error.line > 0 && <span className="font-medium">Line {error.line}: </span>}
                    {error.message}
                    </span>
                    <span className="block underline">{hint}</span>
                  </button>
                </div>
              )}
            </aside>
          )}

          <section className="min-w-0 flex-1" aria-label="Preview" inert={isMobile && mobileTab !== 'preview'}>
            <DiagramPreview
              diagram={diagram}
              error={error}
              hint={hint}
              onJump={jumpToError}
              vars={vars}
              padding={exportOptions.padding}
              background={background}
              fitKey={fitKey}
              emptyHint={isMobile ? 'Start in the Edit tab' : 'Choose Chart or write Mermaid on the left'}
            />
          </section>

          {(isMobile || showDesign) && (
            <aside
              className={cn(
                'overflow-y-auto bg-white dark:bg-zinc-900',
                isMobile ? 'absolute inset-0 z-10' : 'w-[300px] shrink-0 border-l border-zinc-200 dark:border-zinc-800',
                isMobile && mobileTab !== 'design' && 'hidden',
              )}
              aria-label="Design"
            >
              <div className={cn(isMobile && 'mx-auto max-w-lg')}>
                <h2 className="flex h-13 items-center gap-2 border-b border-zinc-200 px-5 text-sm font-semibold dark:border-zinc-800"><Palette className="size-4 text-violet-500" />Design</h2>
                <ThemePanel key={themesVersion} slices={slices} theme={theme} onChange={setTheme} />
              </div>
            </aside>
          )}
        </main>

        {isMobile && (
          <nav className="flex shrink-0 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pb-[env(safe-area-inset-bottom)]" aria-label="Panels">
            {MOBILE_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMobileTab(id)}
                aria-current={mobileTab === id ? 'page' : undefined}
                className={cn(
                  'relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                  mobileTab === id ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400',
                )}
              >
                <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', mobileTab === id && 'bg-zinc-100 dark:bg-zinc-800')}>
                  <Icon className="size-4.5" />
                </span>
                {label}
                {id === 'code' && error && <span className="absolute top-2 left-[calc(50%+14px)] size-2 rounded-full bg-red-500" aria-label="Syntax error" />}
              </button>
            ))}
          </nav>
        )}

        {dragging && (
          <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-2xl border-2 border-dashed border-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/80 text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Drop a .mmd or .md file to open it
          </div>
        )}

        <ExportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          source={source}
          theme={theme}
          title={title}
          options={exportOptions}
          onOptionsChange={setExportOptions}
        />
        <ShareDialog open={shareOpen} onOpenChange={setShareOpen} title={title} source={source} theme={theme} />
        <TemplateGallery
          open={templatesOpen}
          onOpenChange={setTemplatesOpen}
          vars={vars}
          config={config}
          fontStack={font.stack}
          background={theme.colors.bg}
          onPick={(t) => {
            replaceSource(t.source, t.name)
            setTemplatesOpen(false)
          }}
        />
      </div>
      {shareState && (
        // Keyed by content so image permission given to one link never carries over to the next.
        <SharedView key={shareState.status === 'ready' ? JSON.stringify(shareState.shared) : 'pending'} state={shareState} source={source} theme={theme} onAccept={acceptShared} onClose={closeShared} />
      )}
    </TooltipProvider>
  )
}
