import { fields, oneOf, words } from './fields'

const NAME = 80
const LINE = 200

/** What the check-up says is missing, in a line of the panel to play beside. */
export type PlayingLack = {
  readonly key: string
  readonly basis: 'broken' | 'missing' | 'unsure' | 'advice'
  readonly icon: string
  readonly title: string
}

export function readLack(raw: unknown): PlayingLack | null {
  const from = fields(raw, 'lack')
  const basis = oneOf(['broken', 'missing', 'unsure', 'advice'], from.basis)
  return (
    basis && {
      key: words(from.key, NAME),
      basis,
      icon: words(from.icon, NAME),
      title: words(from.title, LINE)
    }
  )
}
