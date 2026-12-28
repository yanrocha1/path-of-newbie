/** The words of a title, the last of them in italic ember: from its little word on, or only the last
 *  one. A single word stays whole. */
const LAST_PART = /^(.+?)\s+((?:of|de|do|da|dos|das)\s.+|\S+)$/

export function emberOf(title: string): readonly [string, string | null] {
  const [, first, last] = LAST_PART.exec(title) ?? []
  return first && last ? [first, last] : [title, null]
}

export function Titled({ children }: { children: string }): React.JSX.Element {
  const [first, last] = emberOf(children)
  return (
    <>
      {first}
      {last === null ? null : (
        <>
          {' '}
          <i>{last}</i>
        </>
      )}
    </>
  )
}
