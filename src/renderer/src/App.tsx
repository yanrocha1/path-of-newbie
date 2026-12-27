import { createPortal } from 'react-dom'
import { useLayoutEffect } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ConfirmationDialogProvider } from './components/dismiss/confirmation/confirmation-dialog'
import { WindowControls } from './app-shell/chrome/WindowControls'
import { TitleBarOverlaySync } from './app-shell/chrome/TitleBarOverlaySync'
import {
  MAC_TRAFFIC_LIGHTS_WIDTH,
  WINDOW_CONTROLS_HEIGHT,
  WINDOW_CONTROLS_WIDTH,
  hasCustomWindowControls,
  supportsLinuxTilingWindowMode
} from './app-shell/chrome/app-window-chrome'
import { useAppChromeLayout } from './app-shell/chrome/use-app-chrome-layout'
import { useWindowControlsOverlay } from './app-shell/chrome/use-window-controls-overlay'
import { useAppSessionPersistence } from './app-shell/storage/use-app-session-persistence'
import { usePersistedUIWriter } from './app-shell/storage/use-persisted-ui-writer'
import { StructuredAgentSessionAttentionBridge } from './components/native-chat/session/attention/StructuredAgentSessionAttentionBridge'
import { StructuredAgentSessionStatusBridge } from './components/native-chat/session/status/StructuredAgentSessionStatusBridge'
import { useAppStore } from './store'
// poe2: minimal boot + our shell replacing Orca's developer/IDE surfaces.
import { usePoe2AppBoot } from './app-shell/poe2-app-boot'
import { Poe2Shell } from './poe2/shell/Poe2Shell'
import { Poe2RootSurfaces } from './poe2/shell/Poe2RootSurfaces'

function PersistedUIWriter(): null {
  usePersistedUIWriter()
  return null
}

function App(): React.JSX.Element {
  const layout = useAppChromeLayout()
  const tilingWindowMode = useAppStore(
    (s) => supportsLinuxTilingWindowMode && s.settings?.linuxTilingWindowMode === true
  )
  const nativeControls = useWindowControlsOverlay()
  // A native overlay was fixed at window creation; tiling's close-only chrome applies to frameless windows only.
  const tilingControls = tilingWindowMode && !nativeControls.active
  const windowControlsWidth = nativeControls.active
    ? `${nativeControls.trailing}px`
    : tilingControls
      ? '46px'
      : WINDOW_CONTROLS_WIDTH
  const leadingWindowControlsWidth = `${nativeControls.leading}px`
  const compactWorkspaceChrome = tilingControls && layout.workspaceChromeActive
  const windowControlsHeight = compactWorkspaceChrome
    ? 'var(--workspace-tab-row-height)'
    : WINDOW_CONTROLS_HEIGHT
  const layoutStyle: React.CSSProperties & Record<`--${string}`, string> = {
    '--collapsed-sidebar-header-width': `${layout.collapsedSidebarHeaderWidth}px`,
    ...(compactWorkspaceChrome && { '--app-header-height': windowControlsHeight })
  }

  // poe2: hydrate only settings, UI, local structured chats, and quota; skip IDE/SSH/WSL/mobile/plugin hooks.
  usePoe2AppBoot()
  useAppSessionPersistence()

  // Portaled sheets/dialogs live outside .app-layout and need root offsets to clear Windows/Linux controls.
  useLayoutEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--window-controls-width', windowControlsWidth)
    root.setProperty('--window-controls-leading-width', leadingWindowControlsWidth)
    root.setProperty('--window-controls-height', windowControlsHeight)
    root.setProperty('--mac-traffic-lights-width', MAC_TRAFFIC_LIGHTS_WIDTH)
  }, [leadingWindowControlsWidth, windowControlsHeight, windowControlsWidth])

  return (
    <div
      className="app-layout"
      data-linux-tiling-window-mode={tilingWindowMode || undefined}
      style={layoutStyle}
    >
      <PersistedUIWriter />
      <TooltipProvider>
        <ConfirmationDialogProvider>
          <StructuredAgentSessionStatusBridge />
          <StructuredAgentSessionAttentionBridge />
          {/* poe2: was AppWorkspaceShell */}
          <Poe2Shell />
          {nativeControls.active && (
            <TitleBarOverlaySync layout={layout} nativeControls={nativeControls} />
          )}
          {/* poe2: was AppRootSurfaces */}
          <Poe2RootSurfaces />
        </ConfirmationDialogProvider>
        {createPortal(
          <Toaster closeButton toastOptions={{ className: 'font-sans text-sm' }} />,
          document.body
        )}
      </TooltipProvider>
      {/* Electron drag hit-testing follows DOM order, ignoring z-index; render Linux controls last to keep them clickable. */}
      {hasCustomWindowControls && !nativeControls.active && (
        <WindowControls closeOnly={tilingWindowMode} />
      )}
    </div>
  )
}

export default App
