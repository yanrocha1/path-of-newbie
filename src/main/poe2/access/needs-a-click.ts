import { tmpdir } from 'node:os'
import { withValues } from './command-values'
import {
  isInsideFolder,
  namedPlace,
  withoutVariables,
  type ProtectedPlaces
} from './protected-places'

/** What has no way back or acts in the person's name: the person clicks, in every mode. */

/** Where a program is called: also by another program, by its whole path, or in a line for one more shell. */
const RUNS = String.raw`(?:^|[\n;|&({]|(?<=^|[\s;|&({])(?:then|do|else|try|sudo|command|builtin|env|busybox|time|nohup|exec|eval|trap|!|\w+=["']?[^\s"']*["']?|xargs(?:[ \t]+-\S+)*|-exec(?:dir)?|-[a-z]*c|-command|-noprofile|\/{1,2}c)[ \t])[ \t]*["']?[ \t]*(?:\\|(?:[a-z]:)?[\w./\\-]{0,80}[\\/])?`
const ERASES = new RegExp(
  `${RUNS}(?:rm|rmdir|rd|del|erase|unlink|shred|ri|remove-item|clear-recyclebin|clear-content|clc|truncate)(?:\\.exe)?(?=\\s|$)([^\\n;|&)}]*)`,
  'gi'
)
/** Inside a program, or by a list: which files is not in the words. */
const ERASES_UNNAMED = [
  /\bfind\b[^\n;|]*\s-delete\b|\bgit\b(?:[ \t]+-[^\s]+(?:[ \t]+[^\s-][^\s]*)?)*[ \t]+clean\b|\brobocopy\b[^\n;|]*\s\/(?:mir|purge|move?)\b|\brsync\b[^\n;|]*\s--delete/i,
  /\bos\.(?:remove|unlink|rmdir|removedirs)\s*\(|\brmtree\s*\(|\.unlink\s*\(|\b(?:unlink|rm|rmdir)Sync\s*\(|\b(?:fs|promises)(?:\.promises)?\.(?:unlink|rm|rmdir)\s*\(/i,
  /\[(?:system\.)?io\.(?:file|directory)\]::delete|\.delete\(\s*(?:\$true)?\s*\)|\.delete(?:file|folder)\s*\(|(?:%|\bforeach-object)\s+(?:-membername\s+)?["']?delete\b/i,
  /\bperl\b[^\n]*\bunlink\b|\bruby\b[^\n]*(?:\bfile\.(?:delete|unlink)|\bfileutils\.(?:rm|remove))/i,
  /\b(?:mv|move|move-item)\b[^\n;|&]*\s(?:\/dev\/null|nul)(?=\s|$)|(?:^|[\n;|&])[ \t]*(?:format(?:\.com)?[ \t]+[a-z]:|format-volume\b|diskpart\b)/i
]
const LISTED = /\|\s*(?:remove-item|ri|del|rm|xargs)\b/i

const SIGNS_IN = new RegExp(
  `${RUNS}(?:npx\\s+(?:-\\S+\\s+)*)?(?:@anthropic-ai/claude-code|@openai/codex|claude|codex|gh|glab|gcloud|az|aws|npm|pnpm|yarn|docker|opencode|gemini|agy|antigravity|steam|steamcmd|heroku|vercel|firebase|wrangler|hf|huggingface-cli)(?:\\.exe|\\.cmd)?["']?\\s+(?:auth\\s+|sso\\s+|\\/|\\+|acp\\s+--?)?(?:login|signin|sign-in|setup-token)\\b`,
  'i'
)
const SIGNS_IN_WINDOW = /\bconnect-azaccount\b|\bget-credential\b|\brunas\b\s/i
/** A message to a seller or an instant buy, by the game's own trade site. */
export const BUYS = /pathofexile\.com\/api\/trade2?\/(?:whisper|instant)/i

const GOES =
  /(?:^|[\n;&|({]\s*)(?:cd|chdir|pushd|sl|set-location|push-location)\s+(?:\/d\s+)?("[^"]*"|'[^']*'|[^\s;&|)}]+)/gi
const bare = (word: string): string => word.replace(/^["']|["']$/g, '')

/** What is thrown away anyway: temporary, or in the folder the app gives the conversation. */
export function isPassing(asked: string, places: ProtectedPlaces, workspace: string): boolean {
  // Git Bash's own name for it.
  if (process.platform === 'win32' && /^\/tmp\/[^.]/.test(asked) && !asked.includes('..')) {
    return true
  }
  const place = namedPlace(asked, places)
  const { TEMP = tmpdir(), TMP = TEMP } = places.env ?? process.env
  return (
    !/[$`%{}]/.test(place) &&
    [TEMP, TMP, workspace].some(
      (folder) => isInsideFolder(folder, asked, places) && namedPlace(folder, places) !== place
    )
  )
}

/** Git Bash's `/tmp` is the temporary folder of Windows. */
const inTemporary = (text: string, places: ProtectedPlaces): string => {
  const { TEMP = tmpdir() } = places.env ?? process.env
  const told = text.replace(/\$\{TMPDIR:-\/tmp\/?\}/g, '/tmp')
  return process.platform === 'win32'
    ? told.replace(
        /(^|[\s"'=])\/tmp(?=[\s"';&|)]|$)/g,
        (_all, before: string) => `${before}${TEMP}`
      )
    : told
}

function erasesForGood(command: string, places: ProtectedPlaces, workspace: string): boolean {
  const valued = withValues(command, places).text
  if (ERASES_UNNAMED.some((rule) => rule.test(command) || rule.test(valued))) {
    return true
  }
  const text = withoutVariables(inTemporary(valued, places), places)
  const moves = [...text.matchAll(GOES)]
  return [...text.matchAll(ERASES)].some((found) => {
    const words = [...new Set(found[1]?.match(/"[^"]*"|'[^']*'|[^\s"',]+/g))]
      .filter((word) => !/^(?:-|\/[a-z]$|\d?>)/i.test(word) && !/^\$(?:true|null)$/i.test(word))
      .map(bare)
    const before = moves.filter((move) => move.index < found.index)
    const went = before.reduce<readonly string[]>(
      (all, move) => [
        ...all,
        namedPlace(bare(move[1] ?? ''), { ...places, cwd: all.at(-1) ?? places.cwd })
      ],
      [places.cwd]
    )
    // Only after `&&` is it sure that it went; else it may still be in any of those before.
    const isSure =
      !before.some((move) => move[1] === '-') &&
      !/[;\n|(]|(?<!&)&(?!&)/.test(text.slice(before[0]?.index ?? 0, found.index).trim())
    const from = isSure ? went.slice(-1) : went
    const isListed = LISTED.test(found[0]) || words.length === 0
    return (
      isListed ||
      !words.every((word) => from.every((cwd) => isPassing(word, { ...places, cwd }, workspace)))
    )
  })
}

export const commandNeedsClick = (
  command: string,
  places: ProtectedPlaces,
  workspace: string
): boolean =>
  SIGNS_IN.test(command) ||
  SIGNS_IN_WINDOW.test(command) ||
  BUYS.test(command) ||
  erasesForGood(command, places, workspace)
