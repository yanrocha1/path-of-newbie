/** Each word of a command that may name a place. */
export function wordsOf(text: string): string[] {
  const words = text.match(/"[^"]*"|'[^']*'|[^\s"'|&;<>(),]+/g) ?? []
  return words.flatMap((word) => {
    const inner = word.replace(/^["']|["']$/g, '')
    return [inner, inner.replace(/^[-/\w]+[=:](?=[\\/~.]|[a-z]:)/i, '')]
  })
}

/** `"a b/"c*` is one word to a shell. */
export const gluedIn = (text: string): string[] =>
  (text.match(/(?:"[^"]*"|'[^']*'|[^\s"'|&;<>(),]+)+/g) ?? [])
    .filter((word) => /[^"']["']|["'][^"']/.test(word.slice(1, -1)))
    .map((word) => word.replace(/["']/g, ''))

/** What a command hands another shell, such as `bash -c "cat '/c/a b/c'"`, and a name whose spaces Bash
 *  marks, as `/c/a\ b/c`. */
export const handedOver = (text: string): string[] => [
  ...(text.match(/"[^"]*"|'[^']*'/g) ?? [])
    .map((word) => word.slice(1, -1))
    .filter((inner) => /["']/.test(inner))
    .flatMap(wordsOf),
  ...(text.match(/(?:\\ |[^\s"'|&;<>(),])+/g) ?? [])
    .filter((word) => word.includes('\\ '))
    .map((word) => word.replaceAll('\\ ', ' '))
]

const PLACE = String.raw`("[^"]*"|'[^']*'|[^\s;&|)}]+)`
const GOES_TO = [
  new RegExp(
    String.raw`(?:^|[\s;&|({"'])(?:cd|chdir|pushd|sl|set-location|push-location)\s+(?:--\s+|\/d\s+|-\w+\s+)?${PLACE}`,
    'gi'
  ),
  // With no `i`: `git -C` goes to a folder, and `Git\bin\bash.exe -c` runs what comes after it.
  new RegExp(
    String.raw`(?<=\b(?:[Tt][Aa][Rr]|[Ee][Nn][Vv]|[Gg][Ii][Tt]|[Mm][Aa][Kk][Ee])\b[^\n;|&]{0,300})\s(?:-C\s*|--(?:directory|chdir)[=\s])${PLACE}`,
    'g'
  )
]
/** The next order to go to a folder, from there on. */
export function nextGoing(text: string, begins: number): RegExpExecArray | null {
  const found = GOES_TO.map((rule) => {
    rule.lastIndex = begins
    return rule.exec(text)
  }).filter((each) => each !== null)
  return found.toSorted((one, other) => one.index - other.index)[0] ?? null
}
/** What stands between two quotes may be the command after `echo "cd "`, and no folder. */
export const MAY_BE_COMMAND = /^["'](?:\s|.*[;&|\n(){}`]|.*\s["']$)/s
