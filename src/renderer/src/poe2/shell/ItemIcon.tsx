import type { ItemKind } from '../build/item-look'
import { Icon } from './Icon'
import { ITEM_SHAPES } from './item-shapes'

/** What kind of piece it is, in the colour of the text around it. Decorative: the name goes beside it. */
export function ItemIcon({ kind, size }: { kind: ItemKind; size?: number }): React.JSX.Element {
  if (kind === 'lifeFlask' || kind === 'manaFlask' || kind === 'charm') {
    return <Icon name={kind} size={size} />
  }
  const line = ITEM_SHAPES[kind]
  return (
    <svg
      className="icon item-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={line} />
    </svg>
  )
}
