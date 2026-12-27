import { BUILD_CODE } from '../../../shared/poe2/report'

/** The short link of a build, which names nobody. One of a person's own page is left out. */
const BUILD_LINK =
  /(?<![\p{L}\p{N}@/.-])(?:https?:\/\/)?(?:www\.)?pobb\.in\/(?:pob\/)?[\w-]{6,24}(?:\/raw)?(?![\p{L}\p{N}_/?#@:%-])/giu

/** Private characters: none of the rules that cut takes one for a letter, a number or a sign. */
const CODE_MARK = '\ue000'
const FIRST_LINK = 0xe001
const MOST_LINKS = 1_000
const MARKS = /[\ue000-\uf8ff]/g

/** Holds a text's builds while the rest of it is searched: half a link or a code opens nothing. */
export function createBuildKeeper(word: string): {
  hide: (text: string) => string
  show: (text: string, cutNames: (link: string) => string) => string
} {
  const links: string[] = []
  return {
    hide: (text) =>
      text
        .replace(BUILD_CODE, CODE_MARK)
        .replace(BUILD_LINK, (link) =>
          links.length < MOST_LINKS
            ? String.fromCharCode(FIRST_LINK + links.push(link) - 1)
            : 'pobb.in'
        ),
    show: (text, cutNames) =>
      text.replace(MARKS, (mark) => {
        if (mark === CODE_MARK) {
          return word
        }
        const link = links[mark.charCodeAt(0) - FIRST_LINK] ?? ''
        return cutNames(link) === link ? link : 'pobb.in'
      })
  }
}

/** What a text of the person's own must not hold before its builds are hidden. */
export function withoutMarks(text: string): string {
  return text.replace(MARKS, '')
}
