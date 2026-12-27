/** The game's own sites, any language's subdomain included. */
const GAME_SITES = ['pathofexile.com', 'pathofexile2.com', 'pathofexile.tw']
/** Publishers of other countries: only the game's own address is the game. */
const PUBLISHER_SITES: ReadonlySet<string> = new Set([
  'poe.kakaogames.com',
  'poe2.kakaogames.com',
  'poe.game.daum.net',
  'poe.game.qq.com'
])
/** Both games' trade, with or without a language before it. */
const TRADE_PATH = /^(?:[a-z]{2}(?:[-_][a-z]{2,4})?\/)?trade2?(?:[^\w.-]|$)/i
/** One plain character written as a code, however many times over: %74, %2574, %252574. */
const CODED = /%(?:25)*([0-7][\da-f])/gi
const MAX_ADDRESS = 8_192

/** Each code is read by itself, so a broken one hides nothing of the rest. It ends: every turn that
 *  changes the path makes it shorter. */
function decoded(path: string): string {
  const read = path.replace(CODED, (_all, code: string) =>
    String.fromCharCode(Number.parseInt(code, 16))
  )
  return read === path ? path : decoded(read)
}

/** Coded slashes and dots only show once read, and a site may follow them or not: either way of
 *  reading the path that leads to the trade counts. */
function leadsToTrade(path: string): boolean {
  const written = decoded(path)
    .split(/[\\/]+/)
    .filter((part) => part !== '' && part !== '.')
  const followed: string[] = []
  for (const part of written) {
    if (part === '..') {
      followed.pop()
    } else {
      followed.push(part)
    }
  }
  return [written, followed].some((parts) => TRADE_PATH.test(parts.join('/')))
}

/** The one rule of what the official trade site is. It opens in the person's own browser, never in
 *  the app: main holds every page to it, and the window reads it to name its buttons. Gives the
 *  address to open, always https and with nothing before the site's name, or null for any other. */
export function tradePage(address: unknown): string | null {
  if (typeof address !== 'string' || address.length > MAX_ADDRESS) {
    return null
  }
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  const host = url.hostname.replace(/\.+$/, '')
  const ofGame =
    PUBLISHER_SITES.has(host) ||
    GAME_SITES.some((site) => host === site || host.endsWith(`.${site}`))
  return /^https?:$/.test(url.protocol) && ofGame && leadsToTrade(url.pathname)
    ? `https://${host}${url.pathname}${url.search}${url.hash}`
    : null
}
