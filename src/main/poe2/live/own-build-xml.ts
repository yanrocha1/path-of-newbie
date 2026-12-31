import type { JewelSlot, WornPiece } from '../../../shared/poe2/live'
import { attributeOfPoint, attributesAt, type PointAttribute } from '../../../shared/poe2/build'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import type { Poe2PhaseSelection, Poe2PlanAttribute } from '../../../shared/poe2/engine'
import { steppedXml } from '../swap/step-xml'
import { numbersIn, one, OVERRIDES } from '../swap/swap-xml'
import {
  applyEdits,
  attributeOf,
  childrenOf,
  setAttribute,
  xmlPlaces,
  type XmlPlace
} from '../swap/xml-places'
import { jewelledXml } from './own-jewels-xml'
import type { PassivePoints } from './passive-points'
import { wholeTree } from './whole-tree'

/** What names an ascendancy in one tree of the file. */
const ASCENDANCY = ['ascendClassId', 'ascendancyInternalId', 'secondaryAscendClassId'] as const

export type OwnBuild = {
  readonly xml: string
  /** The points of an ascendancy no tree of the file has: the engine could not be told of it. */
  readonly withoutAscendancy: boolean
}

export function specsOf(xml: string): { tree: XmlPlace; specs: readonly XmlPlace[] } {
  const tree = one(xmlPlaces(xml), 'Tree')
  if (!tree) {
    throw new Error('no tree')
  }
  return { tree, specs: childrenOf(tree, 'Spec') }
}

/** The stage put in the place of the one the file was saved with, which is where changes go. */
export function withStage(xml: string, { spec, itemSet }: Poe2PhaseSelection): string {
  const { tree } = specsOf(xml)
  const items = one(xmlPlaces(xml), 'Items')
  return applyEdits(xml, [
    ...(spec === undefined ? [] : [setAttribute(xml, tree, 'activeSpec', String(spec))]),
    ...(items && itemSet !== undefined
      ? [setAttribute(xml, items, 'activeItemSet', String(itemSet))]
      : [])
  ])
}

const ATTRIBUTE_NAMES = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence'
} as const satisfies Record<PointAttribute, Poe2PlanAttribute>

function overridesIn(xml: string, spec: XmlPlace): Record<PointAttribute, readonly number[]> {
  const overrides = one(spec, 'Overrides')
  const chosen = overrides && one(overrides, 'AttributeOverride')
  const listed = (name: string): number[] =>
    numbersIn(chosen ? attributeOf(xml, chosen, name) : null)
  return {
    str: listed(OVERRIDES.str),
    dex: listed(OVERRIDES.dex),
    int: listed(OVERRIDES.int)
  }
}

/** The build's text with the points the person really has. Skills, pieces and which attribute each
 *  point gives stay as the build has them. */
export function ownBuildXml(
  saved: string,
  stage: Poe2PhaseSelection,
  taken: readonly number[],
  points: PassivePoints,
  /** Theirs. With any of them, the ones of the build are not in the tree. */
  jewels: readonly WornPiece<JewelSlot>[] = [],
  /** `start`: where their class begins, when it may not be the one of the build. */
  person: {
    readonly level: number | null
    readonly start?: number
    readonly worn?: readonly WornPiece[]
  } = { level: null }
): OwnBuild {
  let xml = withStage(saved, stage)
  const { tree, specs } = specsOf(xml)
  const at = Number(attributeOf(xml, tree, 'activeSpec') ?? 1) - 1
  const spec = specs[at]
  if (!spec) {
    throw new Error('no such tree')
  }
  const ascendancyIn = (ids: readonly number[]): string | null =>
    ids.map((id) => points.byId.get(id)?.ascendancy).find(Boolean) ?? null
  const nodesOf = (place: XmlPlace): number[] => numbersIn(attributeOf(xml, place, 'nodes'))
  const mine = ascendancyIn(taken)
  const now = nodesOf(spec)
  const like = specs.find((one) => ascendancyIn(nodesOf(one)) === mine)
  const withoutAscendancy = mine !== null && !like
  const starts = new Set(points.startOf.values())
  const ascendancyStart = mine
    ? [...points.byId.values()].find((one) => one.isAscendancyStart && one.ascendancy === mine)?.id
    : undefined
  const begins = person.start === undefined ? now.filter((id) => starts.has(id)) : [person.start]
  const wanted = new Set([
    ...now.filter((id) => starts.has(id)),
    ...wholeTree(taken, begins, points, person.level, person.worn ?? jewels),
    ...taken.filter((id) => !withoutAscendancy || !points.byId.get(id)?.ascendancy),
    ...(ascendancyStart !== undefined && !withoutAscendancy ? [ascendancyStart] : [])
  ])
  if (like && like !== spec) {
    xml = applyEdits(
      xml,
      ASCENDANCY.flatMap((name) => {
        const value = attributeOf(xml, like, name)
        return value === null ? [] : [setAttribute(xml, spec, name, value)]
      })
    )
  }
  const has = new Set(now)
  const trees = specs.map((place) => ({ attributeOverrides: overridesIn(xml, place) }))
  const said = trees[at]!.attributeOverrides
  // A point they have and their stage does not say has the attribute of the nearest stage that does.
  const attributes = [...attributesAt(trees, at + 1)].flatMap(([id, one]) =>
    wanted.has(id) && attributeOfPoint(said, id) === null
      ? [{ id, attribute: ATTRIBUTE_NAMES[one] }]
      : []
  )
  const plan = {
    ...UNCHANGED_PLAN,
    attributes,
    add: [...wanted].filter((id) => !has.has(id)),
    remove: now.filter((id) => !wanted.has(id))
  }
  // No point is put in one set of weapons alone: the game's log does not say which.
  const stepped = steppedXml(xml, plan, { items: [], weaponSet: 1 }, [], null)
  return {
    xml: jewels.length > 0 ? jewelledXml(stepped, jewels) : stepped,
    withoutAscendancy
  }
}
