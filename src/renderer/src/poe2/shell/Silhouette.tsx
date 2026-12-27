import type { ItemKind } from '../build/item-look'
import { ItemIcon } from './ItemIcon'
import { SILHOUETTES, type Layer, type Metal, type Silhouette as Shape } from './silhouette-shapes'
import '../styles/poe2-silhouettes.css'

const isDrawn = (kind: ItemKind): kind is keyof typeof SILHOUETTES => kind in SILHOUETTES

const metalClass = (metal: Metal, darker = false): string =>
  metal === 'glow'
    ? darker
      ? 'glow dim'
      : 'glow'
    : `metal-${Math.min(3, metal + (darker ? 1 : 0))}`

function Part({ layer, height }: { layer: Layer; height: number }): React.JSX.Element {
  const { d, metal, line, mirror } = layer
  const shape = (className: string, transform?: string): React.JSX.Element => (
    <path
      d={d}
      className={line ? `${className} line` : className}
      style={line ? { strokeWidth: line } : undefined}
      transform={transform}
    />
  )
  return mirror === 'none' ? (
    shape(metalClass(metal))
  ) : (
    <>
      {shape(metalClass(metal))}
      {shape(
        metalClass(metal, true),
        mirror === 'down' ? `matrix(1 0 0 -1 0 ${height})` : 'matrix(-1 0 0 1 64 0)'
      )}
    </>
  )
}

/** The drawing of a kind of piece. `carved` is the mark of an empty place, sunk in the stone; without
 *  it, the piece is there and we have no picture of it. Decorative: the name goes beside it. */
export function Silhouette(props: { kind: ItemKind; carved?: boolean }): React.JSX.Element {
  const { kind, carved = false } = props
  if (!isDrawn(kind)) {
    return <ItemIcon kind={kind} />
  }
  const { height, layers }: Shape = SILHOUETTES[kind]
  return (
    <svg
      className={`silhouette ${carved ? 'carved' : 'forged'} kind-${kind}`}
      viewBox={`0 0 64 ${height}`}
      aria-hidden="true"
    >
      {layers.map((layer, index) => (
        <Part key={index} layer={layer} height={height} />
      ))}
    </svg>
  )
}
