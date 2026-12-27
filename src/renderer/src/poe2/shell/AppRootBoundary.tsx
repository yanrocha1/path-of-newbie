import { useEffect } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'

/** Draws nothing: public/poe2-start-failure.js shows our screen over an empty root, and hears from here
 *  that there is nothing to wait for. A contained error reaches neither window nor the page. */
function AppRootFailure(): null {
  useEffect(() => {
    window.dispatchEvent(new Event('poe2:app-root-failed'))
  }, [])
  return null
}

export function AppRootBoundary({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <RecoverableRenderErrorBoundary
      boundaryId="app.root"
      surface="app-root"
      fallback={() => <AppRootFailure />}
    >
      {children}
    </RecoverableRenderErrorBoundary>
  )
}
