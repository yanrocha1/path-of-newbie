import { useBrowser } from '../browser/browser-store'
import { openPage } from '../browser/open-page'
import { GUIDE_NAMES, guideOf, type GuideSite } from '../build/guide-links'
import type { TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { openOutside } from '../screens/open-outside'
import { add, say, useBring, type AppLine } from './bring-state'

/** Where each guide's button is. */
const GUIDES: Record<GuideSite, TextKey> = {
  maxroll: 'bringMaxroll',
  mobalytics: 'bringMobalytics'
}

function tellGuide(guide: { site: GuideSite; url: string }, outside: boolean): void {
  const params = { site: GUIDE_NAMES[guide.site] }
  add(
    say(
      { key: outside ? 'bringOutside' : 'bringHere', params },
      { key: GUIDES[guide.site] },
      { key: 'partsHow' },
      { key: outside ? 'bringDrag' : 'partsArrive' }
    ),
    { wait: 'guide', page: guide.url, guide: null, noButton: false }
  )
}

function tellOffline(guide: { site: GuideSite; url: string }): void {
  add(say({ key: 'bringOffline', params: { site: GUIDE_NAMES[guide.site] } }), {
    wait: 'offline',
    page: guide.url,
    guide: null
  })
}

let stopFollowing = (): void => {}

/** A PC may have a network that leads nowhere, and then only the page finds out. */
function followOpening(guide: { site: GuideSite; url: string }): void {
  stopFollowing()
  const look = (): void => {
    const { wait, page, tray } = useBring.getState()
    const tab = useBrowser
      .getState()
      .tabs.find(({ start, address }) => start === guide.url || address === guide.url)
    if (wait !== 'guide' || page !== guide.url || tray.length > 0) {
      stopFollowing()
    } else if (tab?.trouble === 'offline') {
      stopFollowing()
      tellOffline(guide)
    } else if (tab && !tab.loading) {
      stopFollowing()
    }
  }
  stopFollowing = useBrowser.subscribe(look)
}

/** The guide opens as the person's own visit. The app reads nothing of it: it only waits for the
 *  file that the site's button gives. */
export function openGuide(link: string, outside: boolean): boolean {
  const guide = guideOf(link)
  if (!guide) {
    return false
  }
  if (!navigator.onLine) {
    tellOffline(guide)
    return true
  }
  tellGuide(guide, outside)
  if (outside) {
    openOutside(guide.url)
  } else if (usePoe2Preferences.getState().setupDone) {
    openPage(guide.url)
  } else {
    useBring.setState({ guide: guide.url })
  }
  if (!outside) {
    followOpening(guide)
  }
  return true
}

export function tryGuideAgain(): void {
  openGuide(useBring.getState().page ?? '', false)
}

export const closeGuide = (): void => useBring.setState({ guide: null })

/** The guide again beside the first run, for another version of the build. */
export function reopenGuide(): void {
  const guide = guideOf(useBring.getState().page ?? '')
  if (guide) {
    useBring.setState({ guide: guide.url })
  }
}

/** The page beside the talk already opened in the person's own browser. */
export function wentOutside(): void {
  const guide = guideOf(useBring.getState().page ?? '')
  if (guide) {
    tellGuide(guide, true)
  }
}

export const saysToSave = (first: TextKey): AppLine =>
  say(
    { key: first },
    { key: 'bringOtherSite1', step: true },
    { key: 'bringOtherSite2', step: true },
    { key: 'bringOtherSiteLink' }
  )

/** The person looked for the export button and there is none: the same words again would not help. */
export function noButton(): void {
  add({ who: 'me', say: { key: 'bringNoButton' } })
  add(saysToSave('bringWithoutButton'), { wait: 'page', guide: null, noButton: true })
}

export function openPageOutside(): void {
  const { page, wait } = useBring.getState()
  if (!page) {
    return
  }
  if (wait === 'guide') {
    openGuide(page, true)
  } else {
    openOutside(page)
  }
}
