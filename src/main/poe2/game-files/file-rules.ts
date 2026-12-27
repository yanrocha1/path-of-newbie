// Which files may be read, by name and by content. Anything not named here is refused.
import { withoutHiddenCharacters } from '../../../shared/poe2/hidden-characters'

const TEXT_FILES = /\.(filter|build|xml|txt)$/i

/** The game's log holds other people's conversations; the rest are names people give to logins. */
const PRIVATE_NAMES = [
  /client[^\\/]*\.txt$/i,
  /^settings.*\.xml$/i,
  /(account|login|passw|senha|token|secret|segredo|cookie|credential|session|wallet|private.?key|2fa).*\.(txt|xml)$/i
]
const PRIVATE_FOLDERS = /^(logs?|\..*)$/i

/** The game's settings file also has the account's name, so only the fields below ever leave it. */
export const GAME_SETTINGS_FILE = /^poe2?_production_config\.ini$/i
const HARMLESS_FIELDS = ['language', 'item_filter', 'item_filter_loaded_successfully']

/** Filters the game downloads from the player's list on the site have no extension. */
const ONLINE_FILTERS_FOLDER = /^OnlineFilters$/i
const ONLINE_FILTER_NAME = /^[A-Za-z0-9]{1,40}$/
const ONLINE_FILTER_START = /^#\s*Online Item Filter/i

export function isPrivateFolder(name: string): boolean {
  return PRIVATE_FOLDERS.test(name)
}

/** `segments` is the path inside an allowed folder, the file's own name last. */
export function mayReadFile(segments: readonly string[]): boolean {
  const name = segments.at(-1) ?? ''
  if (
    segments.slice(0, -1).some(isPrivateFolder) ||
    PRIVATE_NAMES.some((rule) => rule.test(name))
  ) {
    return false
  }
  return TEXT_FILES.test(name) || isOnlineFilter(segments)
}

function isOnlineFilter(segments: readonly string[]): boolean {
  return (
    segments.length === 2 &&
    ONLINE_FILTERS_FOLDER.test(segments[0]!) &&
    ONLINE_FILTER_NAME.test(segments[1]!)
  )
}

/** Straight, curly or escaped. */
const QUOTE = String.raw`["'\\\u2018-\u201f]`
const QUOTES = `${QUOTE}{0,9}`

/** Private text under an innocent name: a copied log, settings file or login. Each rule must take
 *  time in step with the file's size: a repeat may never run over line breaks or over its own start,
 *  or one crafted file would freeze the app. */
const PRIVATE_TEXT = [
  /^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d \d+ [0-9a-f]+ \[/m,
  /^[ \t]*account_name[ \t]*=/im,
  /POESESSID/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  // Path of Building's settings, and the logins of Claude (accessToken) and ChatGPT (access_token).
  /(?:access|refresh|last|id|session|auth)_?token["'\\]*[ \t]{0,9}[:=]/i,
  /sessionID["'\\]*[ \t]{0,9}[:=]/i,
  /<Accounts\b|claudeAiOauth|_API_KEY/i,
  // OpenCode's: {"type":"api","key":…} and {"type":"oauth","refresh":…,"access":…}, in any order.
  // Any quotes will do: a chat or a text editor changes them.
  new RegExp(
    `${QUOTE}(?:refresh|access)${QUOTES}[ \\t]{0,9}:[ \\t]{0,9}${QUOTES}[^\\s"'\\\\\u2018-\u201f]`,
    'i'
  ),
  new RegExp(
    `${QUOTE}type${QUOTES}[ \\t]{0,9}:[ \\t]{0,9}${QUOTES}(?:api|oauth|wellknown)${QUOTE}`,
    'i'
  ),
  // The line of the key alone: a long word that has both letters and digits.
  new RegExp(
    `${QUOTE}key${QUOTES}[ \\t]{0,9}:[ \\t]{0,9}${QUOTE}{1,9}(?=[\\w.-]{0,99}\\d)(?=[\\w.-]{0,99}[a-z])[\\w.-]{20}`,
    'i'
  ),
  // The whole file in base64: what every {" becomes. No build's code begins so.
  /(?<![\w+/=-])(?:eyJ|ewog|ew0K)[\w+/-]{60}/,
  /(?<![\w-])sk-(?:ant|proj|svcacct|or)-/i,
  /(?<![\w-])sk-[A-Za-z0-9_-]{20}/,
  /(?<![\w-])eyJ[\w-]{10,}\.eyJ/
]

/** `text` as the AI would get it. */
export function mayShowText(segments: readonly string[], text: string): boolean {
  return (
    !PRIVATE_TEXT.some((rule) => rule.test(text)) &&
    (!isOnlineFilter(segments) || ONLINE_FILTER_START.test(text))
  )
}

/** The game's language and loot filter, and nothing else of its settings. */
export function harmlessSettings(text: string): string[] {
  return HARMLESS_FIELDS.flatMap((field) => {
    const value = new RegExp(`^${field}=(.*)$`, 'm').exec(text)?.[1]?.trim()
    const name = value?.split(/[\\/]/).at(-1)
    return name ? [`${field}=${withoutHiddenCharacters(name).slice(0, 120)}`] : []
  })
}
