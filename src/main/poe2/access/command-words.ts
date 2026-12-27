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
