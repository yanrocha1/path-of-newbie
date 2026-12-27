import { readAddress, tradePage } from '../../../../shared/poe2/web'
import { openOutside } from '../screens/open-outside'
import { showPanel, useShellPlace } from '../shell/shell-place'
import { activeTab, addTab, ownTabs, PAGE_LIMIT, showTab, useBrowser } from './browser-store'
import { goTo } from './web-views'

function showBrowser(): void {
  useShellPlace.setState({ tab: 'web', view: 'tabs', chatting: false })
  showPanel()
}

/** The official trade site goes to the person's own browser. The Browser tab, when it shows, says so. */
function leftForTrade(address: string): boolean {
  const trade = tradePage(address)
  if (trade) {
    openOutside(trade)
    if (useShellPlace.getState().tab === 'web') {
      useBrowser.setState({ refused: 'trade' })
    }
  }
  return trade !== null
}

/**
 * Opens an address in the Browser tab because the person pressed something. An address already open
 * is only shown. What the app does not open is explained there. Never call it without a press.
 */
export function openPage(address: string): void {
  const read = readAddress(address)
  if ('url' in read && leftForTrade(read.url)) {
    return
  }
  showBrowser()
  if ('refused' in read) {
    useBrowser.setState({ active: null, refused: read.refused })
    return
  }
  const tabs = ownTabs(useBrowser.getState())
  const open = tabs.find((tab) => tab.address === read.url)
  if (open) {
    showTab(open.id)
    if (open.trouble) {
      goTo(open.id, read.url)
    }
  } else if (tabs.length < PAGE_LIMIT) {
    addTab(read.url)
  } else {
    const last = activeTab(useBrowser.getState()) ?? tabs[0]
    showTab(last.id)
    goTo(last.id, read.url)
  }
}

/** An address the guide beside the first run leads to. It takes the guide's place, for behind the
 *  first run there may be no Browser tab to show it. */
export function openBeside(id: number, address: string): void {
  const read = readAddress(address)
  if ('url' in read && !leftForTrade(read.url)) {
    goTo(id, read.url)
  }
}

/** What the person wrote in the address field goes in the page they are on. */
export function goToWritten(written: string): boolean {
  const read = readAddress(written)
  if ('refused' in read) {
    useBrowser.setState({ refused: read.refused })
    return false
  }
  if (leftForTrade(read.url)) {
    return true
  }
  const tab = activeTab(useBrowser.getState())
  if (tab) {
    useBrowser.setState({ refused: null })
    goTo(tab.id, read.url)
  } else {
    openPage(read.url)
  }
  return true
}
