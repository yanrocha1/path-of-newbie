/** Commands that only show names, in the shells of Windows, macOS and Linux. */
const SHOWS_NAMES = new Set(
  [
    'ls dir pwd stat file get-childitem gci get-item gi test-path resolve-path',
    'get-location gl get-date'
  ].flatMap((line) => line.split(' '))
)
/** And those that show what is inside a file. */
const SHOWS_CONTENTS = new Set(
  ['cat type head tail wc grep findstr get-content gc select-string sls'].flatMap((line) =>
    line.split(' ')
  )
)
const SHAPES_TEXT = new Set(
  ['measure-object format-table ft format-list fl out-string'].flatMap((line) => line.split(' '))
)

/** Anything that could start a second command, write somewhere or work out a value. */
const MORE_THAN_WORDS = /[<>`^&;,%$(){}\r\n#]/
/** With these a command opens files it does not name, and what is private could be among them. */
const OPENS_UNNAMED = /[*?[\]]/
/** The person's own folders, at the start of a word, as both shells read them. */
const KNOWN_FOLDER =
  /(^|[\s"])\$(?:env:(?:USERPROFILE|APPDATA|LOCALAPPDATA|PUBLIC|userprofile|appdata|localappdata|public)|HOME)(?=[\\/])/g
/** Quotes around a whole word. Anywhere else they glue pieces into a name nobody sees. */
const WHOLE_QUOTED = /(^|[\s|])(?:"[^"|]*"|'[^'|]*')(?=$|[\s|])/g
/** Another PC, a way to a device, or a drive that is not of files: `HKCU:`, `Cert:`. */
const NOT_A_FILE = /[\\/]{2}|[\w.]{2,}:|\b[a-z]:(?![\\/])/i
/** The options a command that opens files may have. Others read a list of files or go down folders. */
const PLAIN_OPTION =
  /^(-(\d+|[abcehilnovwx]|[abcmn]\d+|path|literalpath|pattern|tail|totalcount|first|last|head|raw|encoding|simplematch|casesensitive|context)|\/[in])$/i

/** Whether a command only shows files or folders. Any doubt says no, and then the person is asked. */
export function onlyShows(command: string): boolean {
  // `$HOME` in small letters is nothing in Bash, so only this spelling is known in both shells.
  const text = command.replace(KNOWN_FOLDER, '$1~')
  if (command.length > 1000 || MORE_THAN_WORDS.test(text) || NOT_A_FILE.test(text)) {
    return false
  }
  // Or a mark that only a shell of Linux drops.
  if (
    /["']/.test(text.replace(WHOLE_QUOTED, '$1')) ||
    (text.includes('\\') && text.includes('/'))
  ) {
    return false
  }
  const parts = text.split('|').map((part) => part.trim().split(/\s+/))
  const programs = parts.map(([program]) => program?.toLowerCase() ?? '')
  const isKnown = programs.every((each) =>
    [SHOWS_NAMES, SHOWS_CONTENTS, SHAPES_TEXT].some((some) => some.has(each))
  )
  const showsContents = programs.some((each) => SHOWS_CONTENTS.has(each))
  // A list of names handed to one that opens files opens all of them.
  const isFedNames = showsContents && programs.some((each) => SHOWS_NAMES.has(each))
  const hasOtherOptions = parts.some((words) =>
    words
      .slice(1)
      .some((word) => /^-|^\/[^/\\]{0,2}$|^\/\w+:/.test(word) && !PLAIN_OPTION.test(word))
  )
  return isKnown && !isFedNames && !(showsContents && (OPENS_UNNAMED.test(text) || hasOtherOptions))
}
