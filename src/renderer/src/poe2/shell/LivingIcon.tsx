import { Icon, type IconName } from './Icon'
import '../styles/poe2-symbols.css'

/** Layers of light, unseen until the `[data-gesture]` around them has its turn. */
export function SymbolLight(): React.JSX.Element {
  return (
    <span className="symbol-light" aria-hidden="true">
      <i className="glow" />
      <i className="fill">
        <b />
      </i>
    </span>
  )
}

/** An `Icon` that can come alive, by motion/symbol-turns.ts. Still, it is exactly `Icon`. */
export function LivingIcon(props: { name: IconName; size?: number }): React.JSX.Element {
  return (
    <span className="living">
      <SymbolLight />
      <Icon {...props} />
    </span>
  )
}
