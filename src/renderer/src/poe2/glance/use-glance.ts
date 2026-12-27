import { useEffect, useState } from 'react'
import type { GlanceView } from '../../../../shared/poe2/windows/glance'

/** What the app last sent; null only for the instant before the first look. */
export function useGlance(): GlanceView | null {
  const [view, setView] = useState<GlanceView | null>(null)
  useEffect(() => {
    let told = false
    const stop = globalThis.poe2Glance.onLooked((next) => {
      told = true
      setView(next)
    })
    void globalThis.poe2Glance.look().then((first) => {
      // Something newer may have arrived while this one was on its way.
      if (!told) {
        setView(first)
      }
    })
    return stop
  }, [])
  return view
}
