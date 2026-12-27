import { useEffect, useState } from 'react'
import { WEB_PARTITION } from '../../../../shared/poe2/web'
import type { WebTab } from './browser-store'
import { watchView } from './web-views'

export type MenuRequest = { tab: number; params: Electron.Params }

/** One site's page. It stays alive while hidden: opening it again would ask the site again. */
export function WebPage(props: {
  tab: WebTab
  shown: boolean
  onMenu: (request: MenuRequest) => void
}): React.JSX.Element {
  const { tab, shown, onMenu } = props
  const { id, start } = tab
  const [view, setView] = useState<Electron.WebviewTag | null>(null)
  useEffect(() => (view ? watchView(id, view) : undefined), [view, id])
  useEffect(() => {
    const open = (event: Electron.ContextMenuEvent): void =>
      onMenu({ tab: id, params: event.params })
    view?.addEventListener('context-menu', open)
    return () => {
      view?.removeEventListener('context-menu', open)
    }
  }, [view, id, onMenu])
  return (
    <webview
      ref={(element) => setView(element as Electron.WebviewTag | null)}
      partition={WEB_PARTITION}
      src={start}
      className={shown ? 'web-page' : 'web-page away'}
    />
  )
}
