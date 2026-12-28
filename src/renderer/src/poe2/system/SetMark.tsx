import type { WeaponSet } from '../../../../shared/poe2/live'
import './common.css'
import './words.css'

/** Set 1 is a diamond and set 2 a hexagon, always with the number: never the colour alone.
 *  Decorative: the words beside it, or the name of the button, say the set. */
export function SetMark(props: {
  set: WeaponSet
  /** `small` in a line of text, `big` over the tree. */
  size?: 'small' | 'big'
}): React.JSX.Element {
  return (
    <span className="po-set" data-set={props.set} data-size={props.size} aria-hidden="true">
      {props.set}
    </span>
  )
}
