import { useCallback, useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import BrowserFind from '@/components/browser-pane/assemble-chrome/find/BrowserFind'
import { useSettingsPlace } from '../settings/settings-place'
import { activeTab, closeTab, ownTabs, showTab, useBrowser, type WebTab } from './browser-store'
import { BrowserBar, BrowserTabs, focusAddress } from './BrowserBar'
import { BrowserStart } from './BrowserStart'
import { PageMenu } from './PageMenu'
import { PageNotices } from './PageNotices'
import { PageTrouble } from './PageTrouble'
import { useWebEvents } from './web-events'
import { WebPage, type MenuRequest } from './WebPage'
import { goBack, goForward, reload, withView } from './web-views'
import '../styles/poe2-browser.css'

/** The keys of any browser, while this tab shows and the person is not writing to the AI. */
function useBrowserKeys(shown: boolean): void {
  useEffect(() => {
    if (!shown) {
      return
    }
    const press = (event: KeyboardEvent): void => {
      if (event.shiftKey || event.metaKey || event.isComposing) {
        return
      }
      const busy =
        useSettingsPlace.getState().open || document.querySelector('dialog[open], .setup-layer')
      if (busy || (event.target instanceof Element && event.target.closest('.left-side'))) {
        return
      }
      const tab = activeTab(useBrowser.getState())
      const key = `${event.ctrlKey ? 'ctrl ' : ''}${event.altKey ? 'alt ' : ''}${event.key.toLowerCase()}`
      if (key === 'ctrl t') {
        showTab(null)
        focusAddress()
      } else if (tab && key === 'ctrl f') {
        useBrowser.setState({ finding: true })
      } else if (tab && key === 'ctrl w') {
        closeTab(tab.id)
      } else if (tab && (key === 'ctrl r' || key === 'f5')) {
        reload(tab)
      } else if (tab && key === 'alt arrowleft') {
        goBack(tab.id)
      } else if (tab && key === 'alt arrowright') {
        goForward(tab.id)
      } else if (key === 'escape') {
        useBrowser.setState({ finding: false })
        return
      } else if (key !== 'ctrl r' && key !== 'ctrl w' && key !== 'f5') {
        return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [shown])
}

function FindInPage({ tab }: { tab: WebTab }): React.JSX.Element {
  const finding = useBrowser((state) => state.finding)
  const page = useMemo(
    () => ({
      get current() {
        return withView(tab.id, (view) => view)
      }
    }),
    [tab.id]
  )
  return (
    <div className="poe2-native web-find">
      <BrowserFind
        browserPageId={String(tab.id)}
        isOpen={finding && !tab.trouble}
        onClose={() => useBrowser.setState({ finding: false })}
        webviewRef={page}
      />
    </div>
  )
}

/** The Browser tab. It also hears the pages while another tab of the app shows. Its pages stay mounted when another tab shows, so they never open again alone. */
export function BrowserPane({ shown }: { shown: boolean }): React.JSX.Element {
  const tabs = useBrowser(useShallow(ownTabs))
  const tab = useBrowser(activeTab)
  const [menu, setMenu] = useState<MenuRequest | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  useWebEvents()
  useBrowserKeys(shown)
  return (
    <div className={shown ? 'web-pane' : 'web-pane away'}>
      {tabs.length > 0 ? <BrowserTabs /> : null}
      <BrowserBar key={tab?.id ?? 'start'} tab={tab} />
      <PageNotices tab={tab} />
      <div className="web-pages">
        {tab?.loading ? <i className="web-loading" /> : null}
        {tabs.map((entry) => (
          <WebPage
            key={entry.id}
            tab={entry}
            shown={shown && entry === tab && !entry.trouble}
            onMenu={setMenu}
          />
        ))}
        {tab ? (
          <>
            <FindInPage key={tab.id} tab={tab} />
            <PageTrouble tab={tab} />
          </>
        ) : shown ? (
          <div className="content">
            <BrowserStart />
          </div>
        ) : null}
        {menu && menu.tab === tab?.id ? <PageMenu request={menu} onClose={closeMenu} /> : null}
      </div>
    </div>
  )
}
