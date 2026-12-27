import { Suspense, useEffect } from 'react'
import {
  DiagramViewerModal,
  NativeChatAccountUsageDialog
} from '@/app-shell/root-surfaces/app-root-lazy-surfaces'
import {
  ModalBoundary,
  OverlayBoundary
} from '@/app-shell/root-surfaces/app-root-surface-boundaries'
import { ZoomOverlay } from '@/app-shell/chrome/ZoomOverlay'
import { useAppStore } from '@/store'

/** Only the root overlays the conversation needs; Orca's programmer surfaces never mount. */
export function Poe2RootSurfaces(): React.JSX.Element {
  const activeModal = useAppStore((state) => state.activeModal)
  useEffect(() => {
    // `/resume` asks for Orca's history of programming chats, which this app does not have.
    if (activeModal === 'agent-session-history') {
      useAppStore.getState().closeModal()
    }
  }, [activeModal])
  return (
    <>
      <Suspense fallback={null}>
        {activeModal === 'chat-account-usage' ? (
          <ModalBoundary boundaryId="modal.chat-account-usage" resetKey>
            <NativeChatAccountUsageDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'diagram-viewer' ? (
          <ModalBoundary boundaryId="modal.diagram-viewer" resetKey>
            <DiagramViewerModal />
          </ModalBoundary>
        ) : null}
      </Suspense>
      <OverlayBoundary boundaryId="overlay.zoom" resetKey="poe2">
        <ZoomOverlay />
      </OverlayBoundary>
    </>
  )
}
