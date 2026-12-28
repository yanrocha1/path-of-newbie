import { useId } from 'react'
import './common.css'
import './words.css'

/** One subject over the picture. No line around it and never one inside another: a part of it is
 *  separated by a thin line or by space. */
export function Block(props: {
  title?: string
  /** At the end of the title: a count, or the choice between the two sets. */
  aside?: React.ReactNode
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const { title, aside, className = '', children } = props
  const id = useId()
  return (
    <section className={`po-block ${className}`} aria-labelledby={title ? id : undefined}>
      {title ? (
        <header>
          <h2 id={id}>{title}</h2>
          {aside}
        </header>
      ) : null}
      {children}
    </section>
  )
}
