import type { TreePoint } from './tree-scene'
import { startName } from './tree-words'

export function nameOf({ node }: TreePoint): string {
  return startName(node) ?? node.name
}

/** A name on the screen, around its middle. */
export type NameBox = { x: number; y: number; half: number }
