import { useMoreBelow } from './use-more-below'

/** All that comes after the point in the column, which scrolls by itself under it: the point stays in
 *  sight while the person goes down the list. It fades at its end only while there is more. */
export function ThenList(props: { title: string; children: React.ReactNode }): React.JSX.Element {
  const box = useMoreBelow()
  return (
    <section className="mr-part mr-then">
      <h3>{props.title}</h3>
      <div ref={box}>{props.children}</div>
    </section>
  )
}
