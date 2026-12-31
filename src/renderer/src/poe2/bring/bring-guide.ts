import type { Poe2BroughtBuild } from '../../../../shared/poe2/build'
import { useBrowser } from '../browser/browser-store'
import { GUIDE_NAMES, guideOf, type GuideSite } from '../build/guide-links'
import type { TextKey } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { setAside } from './bring-flow'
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
    { ...setAside(), wait: 'guide', page: guide.url, guide: null, noButton: false, written: null }
  )
}

function tellOffline(guide: { site: GuideSite; url: string }): void {
  add(say({ key: 'bringOffline', params: { site: GUIDE_NAMES[guide.site] } }), {
    ...setAside(),
    wait: 'offline',
    page: guide.url,
    guide: null,
    written: null
  })
}

/** What a saved page without a list to go by says. */
export const NO_LIST = {
  none: 'bringPageNoList',
  unread: 'bringPageUnread',
  cut: 'bringPageCut'
} as const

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

/** The guide that was beside when the app closed. */
export function followAgain(): void {
  const guide = guideOf(useBring.getState().guide ?? '')
  if (guide) {
    followOpening(guide)
  }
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

/** The guide again beside, for another version of the build. */
export function reopenGuide(): void {
  const guide = guideOf(useBring.getState().page ?? '')
  if (guide) {
    useBring.setState({ guide: guide.url })
  }
}

/** The page beside already opened in the person's own browser. */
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

/** Where Maxroll lists its guides, for who has not chosen one yet. */
const GUIDE_LIST = 'https://maxroll.gg/poe2/build-guides'

/** The guide they are at, or the list of them, in their own browser. The app never enters it. */
export function openGuideSite(): void {
  openOutside(guideOf(useBring.getState().page ?? '')?.url ?? GUIDE_LIST)
}

export function openPageOutside(): void {
  const { page } = useBring.getState()
  if (page) {
    openOutside(page)
  }
}

/** The page of the phases: the one that is open, or the one their files are of. */
const guideOfTray = (page: string | null, tray: readonly Poe2BroughtBuild[]): string | null =>
  [page, ...tray.map(({ guide }) => guide && `https://${guide}`)].find(
    (link) => link && guideOf(link)
  ) ?? null

export const hasGuide = (page: string | null, tray: readonly Poe2BroughtBuild[]): boolean =>
  guideOfTray(page, tray) !== null

/** Leads to the guide, for the phase that is missing. */
export function findInGuide(): void {
  const { page, tray } = useBring.getState()
  const guide = guideOf(guideOfTray(page, tray) ?? '')
  if (guide) {
    useBring.setState({ guide: guide.url, page: guide.url, written: null })
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.guide-pane')?.focus())
  }
}
