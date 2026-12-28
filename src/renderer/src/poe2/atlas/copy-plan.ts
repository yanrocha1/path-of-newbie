import {
  textWithin,
  writePlanText,
  type AtlasPlan,
  type AtlasShownPart,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import type { AtlasProgress } from './atlas-progress'

/** False when the clipboard did not take it. */
export async function copyPlan(
  tree: AtlasTree,
  plan: AtlasPlan,
  parts: readonly AtlasShownPart[],
  now: Pick<AtlasProgress, 'placed' | 'options'>,
  spoilers: boolean
): Promise<boolean> {
  try {
    const text = writePlanText(tree, textWithin(plan.name, spoilers), parts, now)
    await window.api.ui.writeClipboardText(text)
    return true
  } catch (error) {
    console.error('[poe2] the plan was not copied', error)
    return false
  }
}
