import type { TextKey } from '../i18n/use-text'
import type { IconName } from '../shell/Icon'

/** Pages people reach from the app. Our own icons: no site's logo is copied. */
export const GAME_PAGES = {
  site: { name: 'pathofexile2.com', url: 'https://pathofexile2.com/' },
  /** The site alone. A search already filled in goes under the same address: see `tradeLink`. */
  trade: { name: 'pathofexile2.com/trade', url: 'https://pathofexile2.com/trade' },
  wiki: { name: 'poe2wiki.net', url: 'https://www.poe2wiki.net/' },
  /** The PoE 2 version; the project's own page is about both games. */
  pathOfBuilding: {
    name: 'github.com',
    url: 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest'
  }
} as const

export const SHORTCUTS: readonly {
  page: keyof typeof GAME_PAGES
  icon: IconName
  title: TextKey
  text: TextKey
}[] = [
  { page: 'site', icon: 'browser', title: 'shortcutSite', text: 'shortcutSiteText' },
  { page: 'trade', icon: 'shop', title: 'shortcutTrade', text: 'shortcutTradeText' },
  { page: 'wiki', icon: 'book', title: 'shortcutWiki', text: 'shortcutWikiText' },
  { page: 'pathOfBuilding', icon: 'build', title: 'shortcutBuilding', text: 'shortcutBuildingText' }
]
