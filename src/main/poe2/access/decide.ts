import type { AiAccessMode } from '../../../shared/poe2/ai-access'
import { hidesItsWords } from './command-values'
import { BUYS, commandNeedsClick, isPassing } from './needs-a-click'
import { closedInCommand } from './protected-commands'
import {
  hasSecondName,
  holdsProtected,
  isAnotherPc,
  isInsideFolder,
  isOwnToolResult,
  isProtectedPlace,
  namedPlace,
  placesOf,
  plainPlaces,
  type ProtectedPlaces
} from './protected-places'
import { onlyShows } from './reading-commands'
import { tooWideIn } from './wide-commands'
import {
  ANOTHER_PC_REFUSAL,
  APP_FOLDER_REFUSAL,
  APP_PROGRAM_REFUSAL,
  closedRefusal,
  commandRefusal,
  HIDDEN_WORDS_REFUSAL,
  searchTooWide,
  SECOND_NAME_REFUSAL,
  TOO_LONG_REFUSAL,
  wholeFolder
} from './refusals'

/** What an AI wants to do, told the same way whichever AI it is. */
export type AccessRequest =
  /** The app's own tools, the web search and the AI's own notes: they touch nothing here. */
  (
    | { kind: 'harmless' }
    | { kind: 'read'; paths: readonly string[] }
    /** `contents`: it shows what is in the files, not only their names. `only`: the names it looks at. */
    | { kind: 'search'; paths: readonly string[]; contents: boolean; only?: string }
    /** `erases`: these files are gone after it. */
    | { kind: 'edit'; paths: readonly string[]; erases?: readonly string[] }
    /** `touches`: folders its program says it reaches, besides what the command names. */
    | { kind: 'run'; command: string; touches?: readonly string[] }
    | { kind: 'web'; url: string }
    /** Something this app does not know: only the person can say. */
    | { kind: 'other'; paths: readonly string[] }
  ) & {
    /** The folder the AI is in, when it is not the conversation's. */
    from?: string
  }

export type AccessAnswer = { does: 'allow' } | { does: 'ask' } | { does: 'deny'; why: string }

/** What fits in a card the person can still read through. */
const LONGEST_COMMAND = 20_000
/** Nobody reads a card there: it is only what can be checked at once. */
const LONGEST_UNREAD = 40_000

const ALLOW: AccessAnswer = { does: 'allow' }
const ASK: AccessAnswer = { does: 'ask' }
const deny = (why: string): AccessAnswer => ({ does: 'deny', why })

/** A file here or named so runs by itself later, so changing one is as good as running it. The
 *  places come as `plainPlaces` tells them. */
const RUNS_LATER = [
  /\.(exe|msi|msix|appx|appinstaller|dll|node|com|pif|cpl|scr|bat|cmd|ps1|psm1|psd1|ps1xml|vbs|vbe|js|jse|mjs|cjs|asar|ws|wsf|wsh|wsc|sct|hta|chm|lnk|url|website|library-ms|search-ms|settingcontent-ms|scf|theme|msc|reg|inf|sh|bash|zsh|py|pyw|pl|rb|lua|ahk|desktop|service|plist|jar|jnlp|rdp|docm|dotm|xlsm|xlam|xll|pptm)$/,
  /\/(startup|autostart|launchagents|launchdaemons|system32|cron[^/]*)\//,
  /^[a-z]\/(windows|program files( \(x86\))?|programdata)\//,
  /^\/(etc|usr|bin|sbin|boot|lib|opt|system)\//,
  // Settings that programs obey: `.gitconfig`, `.bashrc`, `.vscode/tasks.json`.
  /\/\.[^/]+(\/|$)/,
  /\/(desktop|autorun)\.ini$/
]

function runsLater(asked: string, places: ProtectedPlaces): boolean {
  const appData = places.homes.flatMap((home) => plainPlaces(`${home}/AppData`, places))
  return plainPlaces(asked, places).some(
    (place) =>
      RUNS_LATER.some((rule) => rule.test(place)) ||
      // Programs live there, and what each one starts with.
      appData.some((folder) => place.startsWith(`${folder}/`))
  )
}

/** Sites about the game. An address of any other could carry out what the AI read, or be a trap. */
const KNOWN_SITES =
  /(^|\.)(pathofexile\.com|pathofexile2\.com|poe2db\.tw|poedb\.tw|poe2wiki\.net|poewiki\.net|poe\.ninja|pobb\.in|mobalytics\.gg)$/

function isPlainPage(address: string): boolean {
  try {
    const url = new URL(address)
    return (
      url.protocol === 'https:' &&
      KNOWN_SITES.test(url.hostname) &&
      !url.search &&
      !url.username &&
      !url.port &&
      address.length <= 200
    )
  } catch {
    return false
  }
}

function refusalFor(
  request: AccessRequest,
  places: ProtectedPlaces,
  mode: AiAccessMode
): string | null {
  const from = request.from ? namedPlace(request.from, places) : places.cwd
  const at = { ...places, cwd: from, workspace: places.cwd }
  if (request.kind === 'run') {
    if (request.command.length > (mode === 'full-access' ? LONGEST_UNREAD : LONGEST_COMMAND)) {
      return commandRefusal(TOO_LONG_REFUSAL, request.command)
    }
    if (hidesItsWords(request.command)) {
      return commandRefusal(HIDDEN_WORDS_REFUSAL, request.command)
    }
    const isElsewhere = !isInsideFolder(places.cwd, from, places)
    const closed =
      (isElsewhere && isProtectedPlace(from, places) ? from : undefined) ??
      request.touches?.find(
        (each) => !isInsideFolder(places.cwd, each, at) && isProtectedPlace(each, at)
      ) ??
      closedInCommand(request.command, at)
    if (closed !== null) {
      return commandRefusal(closedRefusal(closed, 'command'), request.command)
    }
    const wide = tooWideIn(request.command, at)
    return wide === null ? null : commandRefusal(wholeFolder(wide), request.command)
  }
  if (request.kind === 'web' || request.kind === 'harmless') {
    return request.kind === 'web' && /^file:/i.test(request.url.trim())
      ? closedRefusal(request.url.trim(), 'file')
      : null
  }
  if (request.paths.some((each) => placesOf(each, at).some(isAnotherPc))) {
    return ANOTHER_PC_REFUSAL
  }
  const closed = request.paths.find((each) => isProtectedPlace(each, at))
  if (closed !== undefined) {
    return request.paths.every((each) => isInsideFolder(places.cwd, each, at))
      ? APP_FOLDER_REFUSAL
      : closedRefusal(closed, 'file')
  }
  if (request.paths.some((each) => hasSecondName(each, at))) {
    return SECOND_NAME_REFUSAL
  }
  const { program } = places
  if (
    request.kind === 'edit' &&
    program &&
    request.paths.some((each) => isInsideFolder(program, each, at))
  ) {
    return APP_PROGRAM_REFUSAL
  }
  if (request.kind !== 'search' || !request.contents) {
    return null
  }
  const { only } = request
  const found = request.paths.map((each) => holdsProtected(each, at, only)).find(Boolean)
  return found ? searchTooWide(found) : null
}

/** Buying, signing in and what is erased for good wait for the person even in full access. */
function needsClick(request: AccessRequest, places: ProtectedPlaces, workspace: string): boolean {
  switch (request.kind) {
    case 'run':
      return commandNeedsClick(request.command, places, workspace)
    case 'web':
      return BUYS.test(request.url)
    case 'edit':
      return request.erases?.some((each) => !isPassing(each, places, workspace)) ?? false
    default:
      return false
  }
}

/** The one rule for the AIs. What is protected comes first, in every mode; a request whose
 *  place is unknown is never let through without the person. */
export function decideAccess(input: {
  mode: AiAccessMode
  request: AccessRequest
  places: ProtectedPlaces
  /** The folders the person lets the AI read without asking. */
  freeFolders: readonly string[]
}): AccessAnswer {
  const { mode, request, places, freeFolders } = input
  const at = request.from ? { ...places, cwd: namedPlace(request.from, places) } : places
  if (
    request.kind === 'read' &&
    request.paths.length > 0 &&
    request.paths.every((each) => isOwnToolResult(each, at))
  ) {
    return ALLOW
  }
  const refused = refusalFor(request, places, mode)
  if (refused) {
    return deny(refused)
  }
  if (request.kind === 'harmless') {
    return ALLOW
  }
  if (needsClick(request, at, places.cwd)) {
    return ASK
  }
  if (mode === 'full-access') {
    // What names no file could be a closed one.
    const isUnnamed = 'paths' in request && request.kind !== 'other' && request.paths.length === 0
    return isUnnamed ? ASK : ALLOW
  }
  switch (request.kind) {
    case 'read':
    case 'search':
      return request.paths.length > 0 &&
        (mode === 'auto' ||
          request.paths.every((each) => freeFolders.some((free) => isInsideFolder(free, each, at))))
        ? ALLOW
        : ASK
    case 'edit':
      return mode !== 'ask' &&
        request.paths.length > 0 &&
        !request.paths.some((each) => runsLater(each, at))
        ? ALLOW
        : ASK
    case 'run':
      return mode === 'auto' && onlyShows(request.command) ? ALLOW : ASK
    case 'web':
      return mode === 'auto' && isPlainPage(request.url) ? ALLOW : ASK
    case 'other':
      return ASK
  }
}
