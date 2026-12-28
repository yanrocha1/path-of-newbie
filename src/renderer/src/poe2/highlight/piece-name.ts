import { ITEM_SLOTS, STATS, type HighlightTarget } from '../../../../shared/poe2/highlight-targets'
import { useGoalItems } from '../build/goal-items'
import { useShownGems } from '../build/shown-pieces'
import { EXAMPLE_ATLAS, EXAMPLE_TREE } from '../data/example-paths'
import { useText } from '../i18n/use-text'

/** The piece of the build, as the screen calls it, for screen readers and hints. */
export function usePieceName(): (target: HighlightTarget) => string {
  const { t } = useText()
  const itemIn = useGoalItems()
  const gems = useShownGems()
  return (target) => {
    const separator = target.indexOf(':')
    const kind = target.slice(0, separator)
    const id = target.slice(separator + 1)
    const slot = kind === 'item' ? ITEM_SLOTS.find((entry) => entry === id) : undefined
    const stat = kind === 'stat' ? STATS.find((entry) => entry === id) : undefined
    if (slot) {
      const { slotName, name, pointable } = itemIn(slot)
      // Another set may show another item there; the place is still right.
      return name && pointable ? `${slotName}: ${name}` : slotName
    }
    if (stat) {
      return t(stat)
    }
    if (kind === 'gem') {
      return gems.find((gem) => gem.id === id && gem.pointable)?.name ?? t('gems')
    }
    if (kind === 'tree') {
      return EXAMPLE_TREE.map.nodes[id]?.[3] ?? t('tree')
    }
    // Never the Atlas point's name: it can hint at the game's content.
    const order = EXAMPLE_ATLAS.steps.findIndex((step) => step.node === id)
    return kind === 'atlas' && order !== -1
      ? `${t('atlas')}, ${t('atlasPoint', { n: order + 1 })}`
      : id
  }
}
