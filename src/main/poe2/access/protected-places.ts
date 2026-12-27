import { type Dirent, readdirSync, readlinkSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import { ownPlaceSync } from '../game-files/own-place'
import {
  PATH_OF_BUILDING_SETTINGS,
  PRIVATE_BY_VARIABLE,
  PRIVATE_FROM_HOME,
  PRIVATE_NAMES,
  SIGNED_IN_APP
} from './protected-list'

/** Where this person's things are, so what is private there can be named. */
export type ProtectedPlaces = {
  /** The person's whole folder, under each name the app knows it by; the last is what `~` means. */
  homes: readonly string[]
  /** This app's own data: accounts, conversations and what the AI may do. */
  appData: string
  /** Where this app is installed: a file changed there would run as the app. */
  program?: string
  /** Where a path without a folder starts from. */
  cwd: string
  /** The app's own folder for the AI, when a command starts from another one. */
  workspace?: string
  env?: NodeJS.ProcessEnv
}

/** What each AI's program writes for itself to read again: a long answer of one of its tools. */
const OWN_TOOL_RESULT =
  /\/projects\/[^/]+\/[^/]+\/tool-results\/[^/]+$|\/opencode\/tool-output\/[^/]+$/

export const slashes = (text: string): string => text.replace(/\\/g, '/')
/** Windows ignores case, dots and spaces at the end, and `:stream`; so every system is read so. */
export const plain = (text: string): string =>
  slashes(text)
    .toLowerCase()
    .replace(/([^/:]):[^/]*/g, '$1')
    .replace(/[. ]+(?=\/|$)/g, (end, at: number, whole: string) =>
      at === 0 || whole[at - 1] === '/' ? end : ''
    )
    .replace(/\/+$/, '')

/** `~`, `%NAME%`, `$env:NAME` and `$NAME`, as the shells read them. */
export function withoutVariables(text: string, places: ProtectedPlaces): string {
  const home = places.homes.at(-1) ?? ''
  const read = (name: string): string | undefined =>
    // Of the shell and not of this app, which is somewhere else.
    /^(old)?pwd$/i.test(name)
      ? undefined
      : /^(home|userprofile)$/i.test(name)
        ? home
        : Object.entries(places.env ?? process.env).find(
            ([key]) => key.toLowerCase() === name.toLowerCase()
          )?.[1]
  return text
    .replace(/%([\w()]+)%|\$env:(\w+)|\$\{env:(\w+)\}|\$\{?(\w+)\}?/gi, (all, a, b, c, d) => {
      return read(String(a ?? b ?? c ?? d)) ?? all
    })
    .replace(/(^|[\s"'=])~(?=$|[\\/\s"'])/g, (_all, before: string) => `${before}${home}`)
}

/** `\\?\C:\`, this PC's own shares and the ways of Git Bash and WSL, told as Windows' plain `C:\`. */
function toldPlainly(text: string): string {
  const drive = process.platform === 'win32' ? '$1:' : '/$1'
  if (process.platform === 'win32' && /^\/[a-z]$/i.test(text)) {
    // Without the mark it would be the folder the program is in.
    return `${text[1]}:\\`
  }
  return text
    .replace(/^[\\/]\?\?[\\/]|^[\\/]{2}[?.][\\/](?=[a-z]:)/i, '')
    .replace(/^[\\/]{2}[?.][\\/]UNC[\\/]/i, '\\\\')
    .replace(/^[\\/]{2}(?:localhost|127\.0\.0\.1|\.|\?)[\\/]([a-z])\$(?=[\\/]|$)/i, '$1:')
    .replace(/^\/(?:cygdrive\/|mnt\/)?([a-z])(?=\/|$)/i, drive)
}

/** The full path of what an AI named. */
export function namedPlace(asked: string, places: ProtectedPlaces): string {
  const text = toldPlainly(
    withoutVariables(asked.trim().replace(/^file:\/\/\/?(?=[a-z]:|\/)/i, ''), places)
  )
  // `C:x` starts from the folder that program is in, not from this one's.
  const [, drive, rest] = /^([a-z]:)(?![\\/])(.*)$/i.exec(text) ?? []
  if (drive !== undefined && rest !== undefined) {
    return places.cwd.toLowerCase().startsWith(drive.toLowerCase())
      ? path.resolve(places.cwd, rest)
      : path.resolve(`${drive}\\`, rest)
  }
  return path.resolve(places.cwd, text)
}

/** Another PC, or a way to a device around the rules here. */
export function isAnotherPc(place: string): boolean {
  return /^[\\/]{2}/.test(place)
}

const MOST_LINKS = 40

/** The real place, following links as far as the path exists, and a link whose end is not there yet.
 *  Never looks at another PC: only asking would already sign in to it. */
function realPlace(target: string): string {
  let rest = ''
  let at = target
  for (let links = 0; !isAnotherPc(at);) {
    try {
      return toldPlainly(path.join(realpathSync.native(at), rest))
    } catch {
      const next = links < MOST_LINKS ? endOfLink(at) : null
      if (next !== null) {
        links += 1
        at = next
        continue
      }
      const up = path.dirname(at)
      if (up === at) {
        return target
      }
      rest = path.join(path.basename(at), rest)
      at = up
    }
  }
  return path.join(at, rest)
}

function endOfLink(at: string): string | null {
  try {
    return path.resolve(path.dirname(at), toldPlainly(readlinkSync(at)))
  } catch {
    return null
  }
}

/** Every place an AI's words could mean. One program works out `%NAME%` and `~`, another takes them
 *  as they are written, and a link may lead from a free folder to a closed one. */
export function placesOf(asked: string, places: ProtectedPlaces): string[] {
  const words = [asked]
  if (/^file:/i.test(asked.trim())) {
    try {
      words.push(decodeURIComponent(asked))
    } catch {
      // Not an encoded address; as written is all it can mean.
    }
  }
  const named = words.flatMap((each) => [
    namedPlace(each, places),
    namedPlace(each, { ...places, homes: ['~'], env: {} })
  ])
  return [...new Set(named.flatMap((each) => [each, realPlace(each)]))]
}

/** A folder of the app as it is written and, when it is that very one, by its real name: Windows also
 *  gives short names, and the whole of the app's data may be on another disk by a link. A link of the
 *  folder itself gives it no other name. */
export function spellingsOf(folder: string, { appData }: ProtectedPlaces): readonly string[] {
  const [written, real, app] = [folder, realPlace(folder), appData].map(plain) as [
    string,
    string,
    string
  ]
  const isItself =
    (isInside(app, written) &&
      real === `${plain(realPlace(appData))}${written.slice(app.length)}`) ||
    ownPlaceSync(path.resolve(folder)) !== null
  return isItself ? [...new Set([written, real])] : [written]
}

export function isInsideFolder(outer: string, asked: string, places: ProtectedPlaces): boolean {
  const folder = plain(realPlace(outer))
  return [namedPlace(asked, places), namedPlace(asked, { ...places, homes: ['~'], env: {} })].every(
    (each) => isInside(folder, plain(realPlace(each)))
  )
}

/** The same places as one text to compare: small letters, `/`, and `c/users` for `C:\Users`. */
export function plainPlaces(asked: string, places: ProtectedPlaces): string[] {
  return placesOf(asked, places).map(plain)
}

export const isInside = (outer: string, inner: string): boolean =>
  inner === outer || inner.startsWith(`${outer}/`)

const KEPT_FOR = 10_000
let kept: { key: string; until: number; folders: readonly string[] } | null = null

/** Also where each one really is: a person short of space moves these to another disk by a link. */
export function privateFolders({
  homes,
  appData,
  env = process.env
}: ProtectedPlaces): readonly string[] {
  const variable = (name: string): string | undefined => env[name]
  const key = JSON.stringify([
    homes,
    appData,
    PRIVATE_BY_VARIABLE.map(([name]) => variable(name)),
    variable('APPDATA'),
    variable('LOCALAPPDATA')
  ])
  if (kept?.key === key && kept.until > Date.now()) {
    return kept.folders
  }
  const named = [
    appData,
    ...homes.flatMap((home) => PRIVATE_FROM_HOME.map((place) => `${home}/${place}`)),
    ...PRIVATE_BY_VARIABLE.flatMap(([name, place]) => {
      const folder = variable(name)
      return folder ? [`${folder}${place}`] : []
    }),
    ...(['Roaming', 'Local'] as const).flatMap((side) => {
      const folder = variable(side === 'Local' ? 'LOCALAPPDATA' : 'APPDATA')
      const start = `AppData/${side}/`
      return folder
        ? PRIVATE_FROM_HOME.filter((place) => place.startsWith(start)).map(
            (place) => `${folder}/${place.slice(start.length)}`
          )
        : []
    })
  ].filter((folder) => path.isAbsolute(folder))
  const folders = [
    ...new Set(named.flatMap((each) => [plain(each), plain(realPlace(path.resolve(each)))]))
  ]
  kept = { key, until: Date.now() + KEPT_FOR, folders }
  return folders
}

export const isPrivateName = (name: string): boolean =>
  PRIVATE_NAMES.some((rule) => rule.test(name))

/** `place` as `plain` tells it. */
export const isPrivatePlace = (place: string, folders: readonly string[]): boolean =>
  folders.some((folder) => isInside(folder, place)) ||
  place.split('/').some(isPrivateName) ||
  PATH_OF_BUILDING_SETTINGS.test(place) ||
  SIGNED_IN_APP.test(place)

export function isOwnToolResult(asked: string, places: ProtectedPlaces): boolean {
  const outer = [places.appData, realPlace(places.appData)].map(plain)
  return plainPlaces(asked, places).every(
    (place) => OWN_TOOL_RESULT.test(place) && outer.some((each) => isInside(each, place))
  )
}

/** Whether what is in this path is never the AI's, whatever the person chose. */
export function isProtectedPlace(asked: string, places: ProtectedPlaces): boolean {
  const folders = privateFolders(places)
  return plainPlaces(asked, places).some((place) => isPrivatePlace(place, folders))
}

/** A second name of a file that may live anywhere on the disk, a login's included. */
export function hasSecondName(asked: string, places: ProtectedPlaces): boolean {
  return placesOf(asked, places).some((place) => {
    try {
      const stat = isAnotherPc(place) ? null : statSync(place)
      return stat !== null && stat.isFile() && stat.nlink > 1
    } catch {
      return false
    }
  })
}

/** How far a folder is looked through before it counts as too wide to search. */
const MOST_ENTRIES = 6000
const MOST_TIME = 300

/** `*.filter`: no private name fits an ending that is not its own. */
const ONE_ENDING = /^(?:\*\*\/)?\*(\.[a-z\d]+)$/i

/** What private thing a search from this folder down would go through, null when none. `only` are
 *  the names it looks at. */
export function holdsProtected(
  asked: string,
  places: ProtectedPlaces,
  only?: string
): string | null {
  const folders = privateFolders(places)
  const named = placesOf(asked, places)
  const under = named.flatMap((place) =>
    folders.filter((folder) => isInside(plain(place), folder))
  )[0]
  if (under !== undefined || named.some(isAnotherPc)) {
    return under?.split('/').at(-1) ?? asked
  }
  const ending = ONE_ENDING.exec(only ?? '')?.[1]?.toLowerCase()
  const until = Date.now() + MOST_TIME
  let left = MOST_ENTRIES
  const next = [realPlace(namedPlace(asked, places))]
  for (let folder = next.pop(); folder !== undefined; folder = next.pop()) {
    for (const entry of entriesOf(folder)) {
      left -= 1
      const place = `${folder}/${entry.name}`
      if (left < 0 || Date.now() > until) {
        return asked
      }
      const isSkipped =
        ending !== undefined && entry.isFile() && !entry.name.toLowerCase().endsWith(ending)
      if (!isSkipped && isPrivatePlace(plain(place), folders)) {
        return entry.name
      }
      // A search does not follow links.
      if (entry.isDirectory()) {
        next.push(place)
      }
    }
  }
  return null
}

export function entriesOf(folder: string): Dirent[] {
  try {
    return readdirSync(folder, { withFileTypes: true })
  } catch {
    return []
  }
}
