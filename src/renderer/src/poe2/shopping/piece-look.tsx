import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { ShownItem } from '../build/shown-item'
import { isEmpty } from '../screens/Inventory'
import { PieceFigure } from '../shell/PieceFigure'

export const figureOf = (slot: ItemSlot, item: ShownItem): React.JSX.Element => (
  <PieceFigure
    slot={slot}
    image={item.image}
    picture={item.picture}
    kind={item.kind}
    empty={isEmpty(item)}
  />
)

export const linesOf = ({ parts }: ShownItem): readonly string[] => [
  ...parts.own,
  ...parts.base,
  ...parts.runeLines
]
