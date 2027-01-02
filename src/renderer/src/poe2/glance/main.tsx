import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { GlanceView, Poe2GlanceApi } from '../../../../shared/poe2/windows/glance'
import { useGlance } from './use-glance'
import '../styles/every-look-glance.css'
import { followWindowCopy } from '../preferences/preferences-store'

declare global {
  // Set by src/preload/poe2-glance.ts, only in these windows.
  // eslint-disable-next-line vars-on-top, no-var
  var poe2Glance: Poe2GlanceApi
}

// These are for looking at while playing: nothing in them keeps moving.
document.documentElement.dataset.poe2Motion = 'still'

// Orca's own renderer and its store stay out of this page: that is what keeps it light.
// Each window brings only its own view, for the same reason.
async function viewHere(): Promise<(view: GlanceView) => React.JSX.Element | null> {
  switch (location.hash) {
    case '#over':
      return (await import('./OverView')).OverView
    case '#whole':
      return (await import('./WholeView')).WholeView
    case '#panel':
      return (await import('../panel/PanelWindow')).PanelWindow
    case '#news':
      return (await import('../panel/PanelKeyNews')).PanelKeyNews
    default:
      return (await import('./SecondView')).SecondView
  }
}

async function start(root: HTMLElement): Promise<void> {
  followWindowCopy()
  const View = await viewHere()
  function Glance(): React.JSX.Element | null {
    const view = useGlance()
    return view && <View {...view} />
  }
  createRoot(root).render(
    <StrictMode>
      <Glance />
    </StrictMode>
  )
}

document.documentElement.dataset.view = location.hash.slice(1)
const root = document.getElementById('root')
if (root) {
  start(root).catch((error: unknown) => console.error('[poe2] the window did not open', error))
}
