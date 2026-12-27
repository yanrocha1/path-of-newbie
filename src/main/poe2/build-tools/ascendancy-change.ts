import { plainName } from '../../../shared/poe2/build-tools'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { PlannerGameData } from '../build/planner-game-data'
import { numbersIn, one } from '../swap/swap-xml'
import { applyEdits, attributeOf, childrenOf, setAttribute, xmlPlaces } from '../swap/xml-places'
import { whoIs } from './new-build'
import { ToolRefused } from './tool-refused'
import { startOfAscendancy } from './tree-changes'

/** Another ascendancy of the same class, with none of its points taken yet: those of the one before are
 *  given back. */
export function ascendancySet(
  xml: string,
  build: Poe2Build,
  tree: Poe2CompactTree | null,
  game: PlannerGameData,
  wanted: string
): { readonly xml: string; readonly ascendancy: string; readonly notes: readonly string[] } {
  const { className, ascendancy: before } = build.character
  const { who, ascendancyId } = whoIs({ game }, className, wanted)
  const ascendancy = who.ascendancy ?? wanted
  const root = xmlPlaces(xml)
  const place = one(root, 'Build')
  const trees = one(root, 'Tree')
  const spec = trees && childrenOf(trees, 'Spec')[build.sets.activeTreeIndex - 1]
  const start = tree && startOfAscendancy(tree, ascendancy)
  if (!place || !spec || !tree || start === null) {
    throw new ToolRefused('The ascendancy of this build cannot be changed here.')
  }
  if (ascendancy.toLowerCase() === before.toLowerCase()) {
    throw new ToolRefused(`This build is already ${plainName(ascendancy)}.`)
  }
  const taken = numbersIn(attributeOf(xml, spec, 'nodes'))
  const kept = taken.filter((id) => !tree.nodes[String(id)]?.ascendancy)
  const given = taken.filter((id) => {
    const node = tree.nodes[String(id)]
    return node?.ascendancy && node.kind !== 'ascendancy-start'
  }).length
  return {
    ascendancy,
    xml: applyEdits(xml, [
      setAttribute(xml, place, 'ascendClassName', ascendancy),
      setAttribute(xml, spec, 'ascendancyInternalId', ascendancyId),
      setAttribute(xml, spec, 'nodes', [...kept, start].join(','))
    ]),
    notes: [
      `${ascendancy} has no point taken yet${given > 0 ? `; the ${given} of ${plainName(before)} were given back` : ''}. Take its notables with changes of kind "point".`
    ]
  }
}
