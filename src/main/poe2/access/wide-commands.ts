import path from 'node:path'
import { withValues } from './command-values'
import {
  entriesOf,
  isAnotherPc,
  isInside,
  isPrivateName,
  namedPlace,
  placesOf,
  plain,
  privateFolders,
  withoutVariables,
  type ProtectedPlaces
} from './protected-places'
import { putTogether } from './spelled-out'

// A command that goes through a whole folder, or takes all of it elsewhere, reaches what is closed inside
// it without a word of it. Only the plain ones are known, as in the rest of what is read of a command.

type Goes = {
  readonly by: RegExp
  /** It shows what is in the files, and does not only carry them. */
  readonly shows: boolean
  /** The places among its words, without the options. */
  readonly places: (words: readonly string[]) => readonly string[]
}
const orHere = (words: readonly string[]): readonly string[] => (words.length > 0 ? words : ['.'])
/** The last one is where it goes to. */
const butLast = (words: readonly string[]): readonly string[] => words.slice(0, -1)
const first = (words: readonly string[]): readonly string[] => words.slice(0, 1)
/** The first one is what is looked for. */
const afterFirst = (words: readonly string[]): readonly string[] => orHere(words.slice(1))

const START = String.raw`^[\s({]*(?:sudo\s+|&\s*)?["']?(?:[^\s"'({]*[\\/])?`
const END = String.raw`(?:\.exe)?["']?(?=\s|$)`
const program = (names: string, rest = ''): RegExp =>
  new RegExp(`${START}(?:${names})${END}${rest}`, 'i')
const DEEP = String.raw`(?=[^|]*\s-(?:[a-z]*r[a-z]*|-(?:dereference-)?recursive)(?=\s|$))`
const OPENS = String.raw`(?=.*(?:-exec(?:dir)?\s|\|\s*(?:xargs|%|foreach-object|get-content|gc|cat|type|select-string|sls|findstr|grep|copy-item|cp|cpi|compress-archive)\b))`

const ALL: readonly Goes[] = [
  { by: program('[ef]?grep|zgrep', DEEP), shows: true, places: afterFirst },
  { by: program('rg|ag|ack'), shows: true, places: afterFirst },
  { by: program('findstr', String.raw`(?=[^|]*\s/[a-z]*s)`), shows: true, places: afterFirst },
  { by: program('find', OPENS), shows: true, places: (words) => orHere(first(words)) },
  {
    by: program('get-childitem|gci|ls|dir', `${DEEP}${OPENS}`),
    shows: true,
    places: (words) => orHere(first(words))
  },
  { by: program('cp|cpi|copy-item', DEEP), shows: false, places: butLast },
  { by: program('cp', String.raw`(?=[^|]*\s-[a-z]*a)`), shows: false, places: butLast },
  { by: program('mv|move|move-item|mi|rsync|scp'), shows: false, places: butLast },
  { by: program('robocopy|xcopy'), shows: false, places: first },
  { by: program('tar', String.raw`\s+(?:-?[a-z]*c|--create)`), shows: false, places: (all) => all },
  { by: program('zip|7za?|compress-archive'), shows: false, places: (all) => all },
  // Another name for a folder is a way into it that the next command would not show.
  { by: program('ln'), shows: false, places: butLast },
  { by: program('mklink|subst'), shows: false, places: (all) => all.slice(1) },
  {
    by: program('new-item|ni', '(?=.*(?:junction|symboliclink))'),
    shows: false,
    places: (all) => all
  }
]

/** Of these the names are only of filters, builds, texts and pictures. */
const ONE_KIND =
  /(?:--include[=\s]|-(?:filter|include|i?name|g|-glob)\s+|--glob=)["']?\*\.(?:filter|build|md|png|jpe?g|webp|csv)\b/i
const GOES =
  /^[\s({]*(?:cd|chdir|pushd|sl|set-location|push-location)\s+(?:--\s+|\/d\s+|-\w+\s+)?("[^"]*"|'[^']*'|[^\s;&|)}]+)/i
const bare = (word: string): string => word.replace(/^["']|["']$/g, '')

/** A whole folder, by its name or by all that is in it. */
const folderOf = (word: string): string =>
  bare(word).replace(/(?:[\\/]+(?:\*+(?:\.\*)?|\.)?)+$/, '')

/** The folder a command goes through or takes away with something closed in it, null when none. */
export function tooWideIn(command: string, places: ProtectedPlaces): string | null {
  const folders = privateFolders(places)
  const text = putTogether(withoutVariables(withValues(command, places).text, places))
  // What a shell inside this one is given is one more command.
  const inside = [...text.matchAll(/\s(?:-c|-command|\/c|\/\/c)\s+(["'])(.*?)\1/gis)].map(
    ([, , of = '']) => of
  )
  const inner = text.replace(/\s(?:-c|-command|\/{1,2}c)\s+(?=[^\s"'])/gi, '\n')
  let from: readonly string[] = [places.cwd]
  for (const part of [inner, ...inside].flatMap((one) =>
    one.split(/\|\||&&|[;\n]|(?<![>&])&(?![>&])/)
  )) {
    const to = GOES.exec(part)?.[1]
    if (to !== undefined) {
      from = from.map((cwd) => namedPlace(bare(to), { ...places, cwd }))
      continue
    }
    if (ONE_KIND.test(part)) {
      continue
    }
    for (const { by, shows, places: among } of ALL) {
      if (!by.test(part)) {
        continue
      }
      const words = (part.split('|')[0]?.match(/"[^"]*"|'[^']*'|[^\s"',]+/g) ?? [])
        .slice(1)
        .filter((word) => !/^(?:-|\/[a-z]{1,3}$|\d?[<>])/i.test(word))
      const found = among(words).find((word) =>
        from.some((cwd) => {
          // Also by its real name: the person's folder has a short one too.
          return placesOf(folderOf(word) || word, { ...places, cwd }).some((place) => {
            const known = plain(place)
            return (
              folders.some((folder) => folder !== known && isInside(known, folder)) ||
              (shows &&
                !isAnotherPc(place) &&
                entriesOf(path.resolve(place)).some(({ name }) =>
                  isPrivateName(name.toLowerCase())
                ))
            )
          })
        })
      )
      if (found !== undefined) {
        return bare(found)
      }
    }
  }
  return null
}
