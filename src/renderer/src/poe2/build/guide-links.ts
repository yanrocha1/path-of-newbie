/** The sites whose guides give a file of the game's planner. The app never reads their pages. */
export type GuideSite = 'maxroll' | 'mobalytics'

export const GUIDE_NAMES: Record<GuideSite, string> = {
  maxroll: 'Maxroll',
  mobalytics: 'Mobalytics'
}

/** Where each site's guide gives the file: the last names we know of what to press, in order. Sites
 *  change them, so the app says what to look for and gives these as an example. A new site needs a
 *  line here, its name and its addresses. */
export const GUIDE_BUTTONS: Record<GuideSite, readonly [string, ...string[]]> = {
  maxroll: ['Export Build Planner (GGG)'],
  mobalytics: ['Build Planner Export', 'Download Build File']
}

const HOSTS: Readonly<Record<string, GuideSite>> = {
  'maxroll.gg': 'maxroll',
  'www.maxroll.gg': 'maxroll',
  'mobalytics.gg': 'mobalytics',
  'www.mobalytics.gg': 'mobalytics'
}

/** The guide a pasted link is of, with an address safe to open; null for any other link. */
export function guideOf(link: string): { site: GuideSite; url: string } | null {
  try {
    const url = new URL(link)
    const site = Object.hasOwn(HOSTS, url.hostname) ? HOSTS[url.hostname] : undefined
    return site && url.protocol === 'https:' && !url.username && !url.password && !url.port
      ? { site, url: url.href }
      : null
  } catch {
    return null
  }
}
