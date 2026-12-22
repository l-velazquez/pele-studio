import { forgetTextWidths } from 'pele'
import { useEffect, useMemo, useState } from 'react'
import { ensureFontLoaded, getFont, MONO_STACK } from '../themes/fonts'
import { themeToConfig, themeToVars, type Theme } from '../themes/types'
import { renderDiagram, renderKeepingSize } from './pele'

/** Renders a diagram with a theme, once the theme's font is ready to be measured. */
export function useDiagram(source: string, theme: Theme, { images = true }: { images?: boolean } = {}) {
  const [fontVersion, setFontVersion] = useState(0)
  const font = getFont(theme.font)

  // Text is measured on a canvas, so the font must be loaded before layout.
  useEffect(() => {
    let cancelled = false
    ensureFontLoaded(font).finally(() => {
      if (cancelled) return
      forgetTextWidths()
      setFontVersion((v) => v + 1)
    })
    return () => {
      cancelled = true
    }
  }, [font])

  const series = theme.series
  const config = useMemo(() => themeToConfig({ series }), [series])
  const outcome = useMemo(
    () => {
      if (fontVersion === 0) return null
      const render = theme.keepSize ? renderKeepingSize : renderDiagram
      return render(source, { fontFamily: font.stack, fontFamilyMono: MONO_STACK, fontSize: theme.fontSize, config, images })
    },
    // fontVersion invalidates cached measurements after a font finishes loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, font.stack, theme.fontSize, theme.keepSize, config, images, fontVersion],
  )
  const vars = useMemo(() => themeToVars(theme, font.stack, MONO_STACK), [theme, font.stack])

  return { font, config, outcome, vars }
}
