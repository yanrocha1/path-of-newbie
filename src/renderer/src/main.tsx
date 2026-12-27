// Install the import-free hook before react-dom reads it during evaluation; the observer below wraps a per-commit property and can load later.
import './diagnostics/react-commits/react-devtools-commit-hook-shim'
import './diagnostics/react-commits/react-commit-cascade-observer'
import './assets/renderer.css'

import { StrictMode } from 'react'
import App from './App'
import { leaveOutRefusedCalls } from './poe2/shell/left-out-calls'
import { AppRootBoundary } from './poe2/shell/AppRootBoundary'
import { installRendererCrashDiagnostics } from './diagnostics/crash-reporting/crash-diagnostics'
import { recordRendererCrashBreadcrumb } from './diagnostics/crash-reporting/crash-breadcrumb-recorder'
import {
  applyCachedPluginAppTheme,
  applyDocumentTheme,
  readCachedPluginAppTheme
} from './app-shell/appearance/document-theme'
import { installFocusedHostGestureWake } from './runtime/rpc/calls/focused-host-gesture-wake'
import { installAppKeyboardRouter } from './lib/keyboard/app-keyboard-router'
import { I18nProvider } from './i18n/I18nProvider'
import { getOrCreateRendererRoot } from './app-shell/startup/react-renderer-root'
import { installOsFileDropCancellationGuard } from './lib/files/drop/os-file-drop-cancellation-guard'
import { installBodyOverlayAttributes } from './lib/overlay-interaction/body-overlay-attributes'
import { applyWindowMaterialToDocument } from './app-shell/appearance/window-material-runtime'

const disposeOsFileDropGuard = installOsFileDropCancellationGuard()
import.meta.hot?.dispose(disposeOsFileDropGuard)
const disposeBodyOverlayAttributes = installBodyOverlayAttributes()
import.meta.hot?.dispose(disposeBodyOverlayAttributes)
// poe2: Orca's conversation asks for bots, workers and program updates, which this app does not have.
leaveOutRefusedCalls()
recordRendererCrashBreadcrumb('renderer_bootstrap_started', { dev: import.meta.env.DEV })
installRendererCrashDiagnostics()
// poe2: no typing-latency, WSL, notice-sound, automation, terminal or browser-page setup here. The app has
// none of those, and they reach window.api modules that src/shared/poe2/ipc-allowlist.ts hides.
installFocusedHostGestureWake()
installAppKeyboardRouter()

applyWindowMaterialToDocument()
const cachedPluginTheme = readCachedPluginAppTheme()
applyDocumentTheme(cachedPluginTheme?.base ?? 'system', { disableTransitions: false })
if (cachedPluginTheme) {
  applyCachedPluginAppTheme(cachedPluginTheme)
}

const rootElement = document.getElementById('root')
if (!rootElement) {
  recordRendererCrashBreadcrumb('renderer_root_missing')
  throw new Error('Renderer root element not found.')
}

function RendererRoot(): React.JSX.Element {
  return (
    <AppRootBoundary>
      <App />
    </AppRootBoundary>
  )
}

getOrCreateRendererRoot(rootElement, import.meta.hot?.data).render(
  <StrictMode>
    <I18nProvider>
      <RendererRoot />
    </I18nProvider>
  </StrictMode>
)
recordRendererCrashBreadcrumb('renderer_bootstrap_rendered')
