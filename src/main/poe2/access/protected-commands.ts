import { statSync } from 'node:fs'
import path from 'node:path'
import { hiddenTexts, withValues } from './command-values'
import {
  entriesOf,
  isAnotherPc,
  isInside,
  isInsideFolder,
  isOwnToolResult,
  isPrivateName,
  isPrivatePlace,
  isProtectedPlace,
  namedPlace,
  placesOf,
  plain,
  privateFolders,
  slashes,
  spellingsOf,
  withoutVariables,
  type ProtectedPlaces
} from './protected-places'
import { asBashReads, putTogether, withoutMarks } from './spelled-out'

/** What a command says when it goes after a login, however it writes the folder. */
const PRIVATE_WORDS = [
  /(?<=^|[\s/"'=(])\.(claude|codex|gemini|ssh|gnupg|aws|azure|kube|password-store|git-credentials|netrc)(?=$|[\s/"').;|&*])/,
  /\bopencode\/(auth|account|opencode\.db)/,
  /\b(cookies\.sqlite|key[34]\.db|logins\.json|loginusers\.vdf)\b/,
  // As the name of a file: "the local state of the Atlas" is only words.
  /(?<=[/"'])(?<!\b(?:grep|rg|select-string)(?:\s+-[a-eg-z-]+)*\s+["'])(login data|local state)(?=$|["'/]|-journal| for account)|(?<=\/)(login data|local state)(?=\s)/,
  /\b(chrome|chromium|edge|brave-browser|vivaldi)\/user data\b|mozilla\/firefox|opera software/,
  /poe2?_production_config(\.ini)?|latestclient\.txt|\/logs\/client\.txt/,
  /poesessid/,
  /\bcmdkey\b|\bvaultcmd\b|\bprotecteddata\b|\bcryptunprotectdata\b|\bpasswordvault\b/,
  /find-(generic|internet)-password|\bgit credential\b|\bsecret-tool\b/,
  /\/(id_rsa|id_ed25519|id_ecdsa)\b|(?<=^|[\s/])auth\.json\b|\.credentials\.json/,
  // What prints a key instead of naming where it is.
  /\bgh(?:\.exe)?\s+auth\s+(?:token|status\b[^\n;|&]*\s(?:-t|--show-token))\b/,
  /\bprint-(?:access|identity|refresh)-token\b|\bget-access-token\b|\bexport-credentials\b/,
  /\baws_(?:secret_access_key|session_token)\b|_authtoken\b|\bdocker-credential-\w+/,
  /\bop(?:\.exe)?\s+(?:read|item\s+get)\b|\bbw(?:\.exe)?\s+(?:get|list|export)\b/,
  /\bkey\s*=\s*clear\b|\breg(?:\.exe)?\s+save\b|\bhistorysavepath\b/,
  /floating-workspace|game-files-permission|ai-access\.json|poe2-api-keys/,
  // Another program's environment or memory, where the key of the AI itself is.
  /\/proc\/[^\s;|&]*(?:environ|\/mem)\b|\bps\s+(?:[auxwfhlr]*e[auxwfhlr]*)(?=$|[\s;|&])/,
  /\breadprocessmemory\b|\bnt(?:wow64)?(?:query(?:information|system)\w*|readvirtualmemory\w*)\b/,
  /\bminidump\w*\b|\bcomsvcs\b|\bprocdump\w*\b|\bgcore\b|\bgdb\b[^\n;|&]*\s-{1,2}p(?:id)?\b/,
  /\b(?:deepseek|openrouter|google_generative_ai|gemini)_api_key\b/
]

const GOES_TO =
  /(?:(?:^|[\s;&|({])(?:cd|chdir|pushd|sl|set-location|push-location)\s+(?:--\s+|\/d\s+|-\w+\s+)?|(?<=\b(?:tar|env|git|make)\b[^\n;|&]{0,300})\s(?:-C\s*|--(?:directory|chdir)[=\s]))("[^"]*"|'[^']*'|[^\s;&|)}]+)/gi
/** Where the shell is after these depends on more than the order of the words. */
const NOT_IN_ORDER =
  /[(){}`]|(?<!&)&(?!&)|(?<!\|)\|(?!\|)|\b(?:if|then|else|for|foreach|while|until|do|case|popd|pop-location|bash|sh|cmd|pwsh|powershell|echo)\b/i

/** `disc*` and `.s?h` as the shells read them, against one name. */
function fits(pattern: string, name: string): boolean {
  if (!/[*?[]/.test(pattern)) {
    return pattern === name
  }
  const rule = pattern
    .replace(/[.+^${}()|\\]/g, '\\$&')
    .replace(/\[!/g, '[^')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  try {
    return new RegExp(`^${rule}$`).test(name)
  } catch {
    return true
  }
}

/** Whether a word with `*` or `?` reaches a closed folder or goes into it. */
function reachesByPattern(word: string, folders: readonly string[]): boolean {
  const parts = word.split('/')
  return folders.some((folder) => {
    const closed = folder.split('/')
    const last = parts[closed.length - 1]
    return (
      last !== undefined &&
      (last !== '*' || parts.length > closed.length) &&
      closed.every((name, at) => fits(parts[at]!, name))
    )
  })
}

/** `poe2_prod*` in the game's folder. With `*` alone nobody named the file. */
function opensPrivateFile(place: string, folders: readonly string[]): boolean {
  const name = path.basename(place)
  return (
    /[*?[]/.test(name) &&
    /[a-z\d]/i.test(name) &&
    !/[*?[]/.test(path.dirname(place)) &&
    !isAnotherPc(place) &&
    entriesOf(path.dirname(place)).some(
      (entry) =>
        isPrivatePlace(plain(path.join(path.dirname(place), entry.name)), folders) &&
        fits(name.toLowerCase(), entry.name.toLowerCase())
    )
  )
}

/** What a script reads of each thing is no file: `$_.Key`, `$e.Key`, `print(e.key)`. */
const withoutFields = (text: string): string =>
  text
    .replace(/(?<!["\w/\\])\$(?:_|psitem)\.key\b(?![./\\])/gi, ' ')
    .replace(/\b[A-Z][a-z]+-[A-Z]\w+[^]*/, (script) =>
      script.replace(/(?<!["'\w/\\])\$\w+\.key\b(?![./\\])/gi, ' ')
    )
    .replace(/(?<=[([])\w+\.key(?=[)\]])/gi, ' ')

function wordsOf(text: string): string[] {
  const words = text.match(/"[^"]*"|'[^']*'|[^\s"'|&;<>(),]+/g) ?? []
  return words.flatMap((word) => {
    const inner = word.replace(/^["']|["']$/g, '')
    return [inner, inner.replace(/^[-/\w]+[=:](?=[\\/~.]|[a-z]:)/i, '')]
  })
}

/** `"a b/"c*` is one word to a shell. */
const gluedIn = (text: string): string[] =>
  (text.match(/(?:"[^"]*"|'[^']*'|[^\s"'|&;<>(),]+)+/g) ?? [])
    .filter((word) => /[^"']["']|["'][^"']/.test(word.slice(1, -1)))
    .map((word) => word.replace(/["']/g, ''))

/** What a program of the AI left for it to read again, by whatever name this shell has for it. */
const OWN_FOLDER = /\/projects\/[^/]+\/[^/]+\/tool-results$/
const OWN_TASK = /\/temp\/claude(?:-\d+)?\/[^/]*floating-workspace\/[^/]+\/tasks\/[^/]+\.output$/

function isOwn(word: string, places: ProtectedPlaces): boolean {
  const all = placesOf(word, places).map(plain)
  const [app, here] = [places.appData, places.cwd].map((each) => spellingsOf(each, places)) as [
    readonly string[],
    readonly string[]
  ]
  return (
    isOwnToolResult(word, places) ||
    all.every((place) => OWN_FOLDER.test(place) && app.some((each) => isInside(each, place))) ||
    all.every((place) => OWN_TASK.test(place)) ||
    all.every((place) => here.includes(place))
  )
}

const WHOLE_WORD =
  /(^|[\s=;|(&<>])("[^"$`*?[\]{}]+"|'[^'$`*?[\]{}]+'|[^\s"'$`*?[\]{};|&<>()]+)(?=$|[\s;|&)<>])/g

/** The command without the words that lead to what is the AI's own. */
const withoutOwn = (text: string, places: ProtectedPlaces): string =>
  text.replace(WHOLE_WORD, (all, before: string, word: string) =>
    /tool-(?:results|output)|floating-workspace/i.test(word) &&
    isOwn(word.replace(/^["']|["']$/g, ''), places)
      ? `${before}.`
      : all
  )

/** Text put in a plain file by the command itself: it is written, not run nor followed. */
const WRITTEN = [
  /(\b(?:cat|tee)\b[^\n|;&]*\.(?:md|txt|filter|csv|json|html)\b["']?\s*<<-?\s*(["']?)(\w+)\2[^\n]*\n)[^]*?\n\s*\3(?=\s|$)/gi,
  /(\b(?:cat|tee)\b[^\n|;&]*<<-?\s*(["']?)(\w+)\2\s*>+\s*\S[^\n|;&]*\.(?:md|txt|filter|csv|json|html)\b["']?[^\n]*\n)[^]*?\n\s*\3(?=\s|$)/gi
]
/** What runs a file whatever its name, or gives it a name that runs. */
const RUNS_A_FILE =
  /(?:^|[\s;&|({"'/])(?:(?:ba|z|da|k)?sh|source|eval|exec|chmod|python[\d.]*|py|node|perl|ruby|php|pwsh|powershell|cmd|iex|invoke-expression|start|xargs|awk|sed)(?:\.exe)?(?=$|[\s;&|)"'])|(?:^|[\n;&|({])[ \t]*\.[ \t]|\.(?:sh|bash|ps1|bat|cmd|py|js|pl|rb|vbs)\b/im
const withoutWritten = (text: string): string =>
  WRITTEN.reduce((left, rule) => {
    const isRunLater = RUNS_A_FILE.test(left.replace(rule, (_all, head: string) => head))
    return isRunLater
      ? left
      : left.replace(rule, (all, head: string, quote: string) =>
          // Without quotes a shell still runs what is inside `$( )`.
          quote || !/\$\(|`/.test(all.slice(head.length)) ? head : all
        )
  }, text)

function isClosed(
  word: string,
  at: ProtectedPlaces,
  here: readonly string[],
  folders: readonly string[]
) {
  if (isOwnToolResult(word, at)) {
    return false
  }
  const isWhole = path.isAbsolute(namedWords(word, at))
  const named = placesOf(word, at)
  return named.some((place) => {
    const known = plain(place)
    // The folder a command runs in is the app's, so a bare name there says nothing.
    return here.some((each) => isInside(each, known)) && !isWhole
      ? isPrivateName(known.split('/').at(-1) ?? '')
      : isPrivatePlace(known, folders) ||
          (/[*?[]/.test(word) &&
            (reachesByPattern(known, folders) || opensPrivateFile(place, folders)))
  })
}
const namedWords = (word: string, at: ProtectedPlaces): string =>
  withoutVariables(word.trim(), at).replace(/^\/(?=[a-z](\/|$))/i, 'C:/')

const isFolderNow = (place: string): boolean => {
  try {
    return !isAnotherPc(place) && statSync(place).isDirectory()
  } catch {
    return false
  }
}

/** Reads the command in its order: each word counts from where the shell is by then. Where that is
 *  not sure, from every place it may be in. */
function closedOnTheWay(text: string, places: ProtectedPlaces, temporary: string): string | null {
  const folders = privateFolders(places)
  const here = spellingsOf(places.cwd, places)
  let from: readonly string[] = [places.cwd]
  let inOrder = true
  let begins = 0
  const wordIn = (part: string): string | null => {
    const bare = withoutFields(part).replace(/\$\{?pwd\}?(?=[/\\"'\s]|$)|\$\(pwd\)/gi, '.')
    const words = [
      ...wordsOf(bare),
      ...wordsOf(bare.replace(/["'`^]/g, '')),
      ...gluedIn(bare)
    ].filter((word) => /[\\/.~*?[]/.test(word) && !/^https?:/i.test(word) && word !== '.')
    return (
      [...new Set(words)].find((word) =>
        from.some((cwd) => isClosed(word, { ...places, cwd }, here, folders))
      ) ??
      // A name alone says something only away from the app's own folder.
      from
        .filter((cwd) => !here.includes(plain(cwd)))
        .flatMap((cwd) =>
          [...new Set(wordsOf(bare))].filter((word) =>
            folders.includes(plain(path.join(cwd, word)))
          )
        )[0] ??
      null
    )
  }
  for (const found of text.matchAll(GOES_TO)) {
    const between = text.slice(begins, found.index)
    const closed = wordIn(between)
    if (closed !== null) {
      return closed
    }
    inOrder &&= !NOT_IN_ORDER.test(between)
    begins = found.index + found[0].length
    const to = (found[1] ?? '').replace(/^["']|["']$/g, '')
    if (to === '-') {
      inOrder = false
      from = [...new Set([places.cwd, ...from])]
      continue
    }
    const next = from.map((cwd) => namedPlace(to, { ...places, cwd }))
    for (const [each, place] of next.entries()) {
      const isHere = isInsideFolder(places.cwd, place, places)
      if (!isHere && !isOwn(place, places) && isProtectedPlace(place, places)) {
        return isProtectedPlace(to, { ...places, cwd: from[each]! }) ? to : place
      }
    }
    const rest = text.slice(begins)
    const isSure =
      inOrder &&
      /^\s*(?:&&|;|\n|$)/.test(rest) &&
      // What follows `&&` runs only where it did go.
      (!/;|\n|\|\|/.test(rest) ||
        next.every((place) => isInside(plain(temporary), plain(place)) || isFolderNow(place)))
    from = isSure ? next : [...new Set([...from, ...next])]
  }
  return wordIn(text.slice(begins))
}

/** The words of a closed place as they are in the command, or null: any part of it that says one. */
function closedWord(text: string, folders: readonly string[], homes: readonly string[]) {
  // Marks a shell drops, which only hide a name here.
  const bare = slashes(text.replace(/\\(?=["' ])/g, ''))
    .toLowerCase()
    .replace(/[`^]/g, '')
  const joined = bare.replace(/["']/g, '')
  for (const rule of PRIVATE_WORDS) {
    const said = rule.exec(bare)?.[0] ?? rule.exec(joined)?.[0]
    if (said) {
      return said
    }
  }
  const whole = joined
    .replace(/\/+/g, '/')
    .replace(/\/(?:cygdrive|mnt)\/([a-z])\//g, '$1/')
    .replace(/([a-z]):(?=\/)/g, '$1')
  const found = folders.find((folder) => {
    for (let at = whole.indexOf(folder); at !== -1; at = whole.indexOf(folder, at + 1)) {
      if (!/[\w-]/.test(whole[at + folder.length] ?? '')) {
        return true
      }
    }
    return false
  })
  const home = homes.map(plain).find((each) => found?.startsWith(`${each}/`))
  return found && home ? `~${found.slice(home.length)}` : (found ?? null)
}

/** A command is only text: this finds the plain ways to reach something private, never all of them.
 *  The screen says so. What comes back is the part that says it, null when none does. */
export function closedInCommand(command: string, places: ProtectedPlaces): string | null {
  const folders = privateFolders(places)
  const { text: valued, temporary } = withValues(command, places)
  const seen = (text: string): string => withoutOwn(withoutWritten(text), places)
  // As a shell that works out these variables reads it, and as one that does not.
  const whole = seen(putTogether(withoutVariables(valued, places)))
  const spelled = asBashReads(valued, places)
  const inBash = seen(withoutVariables(spelled, places))
  const texts = [
    ...new Set([
      whole,
      seen(command),
      seen(withoutVariables(command, places)),
      inBash,
      seen(withoutVariables(withoutMarks(spelled), places))
    ])
  ]
  for (const text of [...texts, ...hiddenTexts(command)]) {
    const said = closedWord(text, folders, places.homes)
    if (said) {
      return said
    }
  }
  return (
    closedOnTheWay(whole, places, temporary) ??
    (inBash === whole ? null : closedOnTheWay(inBash, places, temporary)) ??
    // A name left as it is written goes up from another place than its value.
    wordsOf(command).find((word) => /[%$~].*\.\./.test(word) && isUp(word, places)) ??
    hiddenTexts(command).find((text) => closedOnTheWay(text, places, temporary) !== null) ??
    null
  )
}

const isUp = (word: string, places: ProtectedPlaces): boolean =>
  /%\w+%|\$env:\w+|\$home\b/i.test(word) && isProtectedPlace(word, places)
