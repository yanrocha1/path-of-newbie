import { homedir } from 'node:os'
import path from 'node:path'
import type { ProtectedPlaces } from './protected-places'

// The other ways the shells have to write one name, told as the plain name. It only adds readings of a
// command to look at: nothing here says that a command is fine.

const MOST_SPELLINGS = 64

/** `$'\x2essh'`, as Bash reads it. */
const unescaped = (text: string): string =>
  text.replace(/\$'((?:[^'\\]|\\.)*)'/g, (_all, inner: string) =>
    inner
      .replace(/\\x([\da-f]{1,2})|\\u([\da-f]{1,4})/gi, (_one, a?: string, b?: string) =>
        String.fromCharCode(Number.parseInt(a ?? b ?? '', 16))
      )
      .replace(/\\([0-7]{1,3})/g, (_one, code: string) =>
        String.fromCharCode(Number.parseInt(code, 8))
      )
      .replace(/\\(.)/g, '$1')
  )

const BRACES = /^(.*?)\{([^{}\s]*,[^{}\s]*)\}(.*)$/s

/** `~/.{ssh,x}` told as `~/.ssh ~/.x`. */
const unbraced = (text: string): string =>
  text.replace(/[^\s;|&()]*\{[^{}\s]*,[^{}\s]*\}[^\s;|&()]*/g, (word) => {
    const done: string[] = []
    const next = [word]
    for (let one = next.pop(); one !== undefined; one = next.pop()) {
      const [, before = '', among, after = ''] = BRACES.exec(one) ?? []
      if (among === undefined || done.length + next.length > MOST_SPELLINGS) {
        done.push(one)
      } else {
        next.push(...among.split(',').map((each) => `${before}${each}${after}`))
      }
    }
    return done.join(' ')
  })

/** `~Ana` is the folder of Ana. */
function ofPerson(text: string, homes: readonly string[]): string {
  const home = homes.at(-1) ?? homedir()
  return text.replace(/(^|[\s"'=:(])~([\w.-]+)(?=[\\/])/g, (all, before: string, name: string) =>
    name.toLowerCase() === path.basename(home).toLowerCase() ? `${before}${home}` : all
  )
}

/** The same command as Git Bash would read these. */
export function asBashReads(command: string, places: ProtectedPlaces): string {
  return ofPerson(unbraced(unescaped(command)), places.homes)
}

/** And without the marks before a letter, which Bash drops outside quotes. A path of Windows is none. */
export const withoutMarks = (text: string): string =>
  text.replace(/"[^"]*"|'[^']*'|[^\s"']+/g, (word) =>
    /^["']|[a-z]:\\|^\\\\|%|\$env:/i.test(word) ? word : word.replace(/\\(?=[\w.-])/g, '')
  )

const FOLDERS: Readonly<Record<string, string>> = {
  applicationdata: '$env:APPDATA',
  localapplicationdata: '$env:LOCALAPPDATA',
  commonapplicationdata: '$env:ProgramData',
  userprofile: '$HOME'
}

/** What a program has a longer way to ask for, told as the variable it is. */
export const withPlainVariables = (command: string): string =>
  command
    .replace(/\$\(\s*(\$(?:env:)?\w+|\$\{env:\w+\})\s*\)/gi, '$1')
    .replace(
      /\[(?:system\.)?environment\]::getfolderpath\(\s*["']?(?:\[[\w.+]+\]::)?(\w+)["']?\s*\)/gi,
      (all, name: string) => {
        const folder = FOLDERS[name.toLowerCase()]
        return folder ? `"${folder}"` : all
      }
    )
    .replace(
      /\[(?:system\.)?environment\]::getenvironmentvariable\(\s*["'](\w+)["'][^()]*\)/gi,
      '"$env:$1"'
    )
    .replace(
      /\bos\.(?:environ\[\s*|environ\.get\(\s*|getenv\(\s*)["'](\w+)["']\s*[\])]/g,
      "'$env:$1'"
    )
    .replace(/\bprocess\.env\.(\w+)/g, "'$env:$1'")

const WORD = String.raw`(?:"[^"\n]*"|'[^'\n]*'|[^\s"'()|;,+]+)`
const PART = String.raw`\(*[ \t]*(${WORD})[ \t]*\)*`
const JOIN_PATH = new RegExp(
  String.raw`\bjoin-path[ \t]+(?:-path[ \t]+)?${PART}[ \t]+(?:-childpath[ \t]+)?${PART}(?:[ \t]+(?:-additionalchildpath[ \t]+)?(${WORD}))?`,
  'gi'
)
const JOIN = new RegExp(String.raw`\bjoin\(\s*(${WORD}(?:\s*,\s*${WORD}){1,20})\s*\)`, 'g')
const ADDED = new RegExp(
  String.raw`("[^"\n]*"|'[^'\n]*'|[a-z]:[\\/][^\s"'()+;|]*)[ \t]*\)?[ \t]*\+[ \t]*("[^"\n]*"|'[^'\n]*')`,
  'gi'
)
const FORMAT = new RegExp(
  String.raw`("[^"\n]*\{\d\}[^"\n]*"|'[^'\n]*\{\d\}[^'\n]*')[ \t]*\)?[ \t]*-f[ \t]+(${WORD}(?:[ \t]*,[ \t]*${WORD}){0,9})`,
  'gi'
)
const MOST_ADDED = 8
const bare = (word: string): string => word.replace(/^["']|["']$/g, '')
const wordsOf = (text: string): string[] => (text.match(new RegExp(WORD, 'g')) ?? []).map(bare)

/** A path in pieces, as `Join-Path a b` or `a + '\b'`, told in one. */
export function putTogether(text: string): string {
  let now = text
  for (let turn = 0; turn < MOST_ADDED; turn += 1) {
    const next = now
      .replace(FORMAT, (_all, form: string, of: string) => {
        const words = wordsOf(of)
        return `"${bare(form).replace(/\{(\d)\}/g, (all, at: string) => words[Number(at)] ?? all)}"`
      })
      .replace(ADDED, (_all, one: string, other: string) => `"${bare(one)}${bare(other)}"`)
      .replace(
        JOIN_PATH,
        (_all, ...found: unknown[]) =>
          `"${found
            .slice(0, 3)
            .flatMap((one) => (typeof one === 'string' ? [bare(one)] : []))
            .join('/')}"`
      )
      .replace(JOIN, (_all, of: string) => `"${wordsOf(of).join('/')}"`)
    if (next === now) {
      break
    }
    now = next
  }
  return now
}
