import {
  ATLAS_CLEAR,
  ATLAS_COMPANY,
  ATLAS_DAMAGE,
  ATLAS_DEFENCE,
  ATLAS_GOALS,
  ATLAS_SURVIVAL,
  type AtlasBuildFit
} from './atlas-build-types'
import {
  SLUG,
  refuse,
  fields,
  list,
  pointId,
  oneOf,
  matching,
  text,
  maybe,
  noTwins,
  type Fields
} from './atlas-file-fields'
import { isKnownOption, stepsProblem } from './atlas-steps-check'
import type {
  AtlasPackageTree,
  AtlasPart,
  AtlasRoute,
  AtlasSegment,
  AtlasStep
} from './atlas-types'

// The ready routes and stretches of the Atlas file, checked against its trees.

const MOST = { parts: 40, steps: 1000 } as const
const PART = 'title goal warning steps'.split(' ')
const FIT = 'goals damage defence clear survival company'.split(' ')

function readStep(value: unknown, where: string): AtlasStep {
  const from = fields(value, where, ['point', 'option', 'reason', 'gate'])
  return {
    point: pointId(from.point, `${where}.point`),
    ...maybe(from, 'option', where, (option, at) => matching(option, at, SLUG)),
    ...maybe(from, 'reason', where, text),
    ...maybe(from, 'gate', where, text)
  }
}

function readPart(from: Fields, where: string): AtlasPart {
  return {
    ...maybe(from, 'title', where, text),
    ...maybe(from, 'goal', where, text),
    ...maybe(from, 'warning', where, text),
    steps: list(from.steps, `${where}.steps`, MOST.steps, readStep)
  }
}

function treeNamed(
  trees: readonly AtlasPackageTree[],
  value: unknown,
  where: string
): AtlasPackageTree {
  return trees.find(({ id }) => id === value) ?? refuse(where, 'names a tree that is not here')
}

export function readRoute(
  trees: readonly AtlasPackageTree[],
  value: unknown,
  where: string
): AtlasRoute {
  const from = fields(value, where, ['id', 'tree', 'name', 'parts'])
  const tree = treeNamed(trees, from.tree, `${where}.tree`)
  const parts = list(from.parts, `${where}.parts`, MOST.parts, (part, at) =>
    readPart(fields(part, at, PART), at)
  )
  const steps = parts.flatMap((part) => part.steps)
  const problem = stepsProblem(tree, steps, [])
  if (problem) {
    return refuse(`${where}.parts`, `${problem.code} ${problem.points.slice(0, 5).join(', ')}`)
  }
  return {
    id: matching(from.id, `${where}.id`, SLUG),
    tree: tree.id,
    name: text(from.name, `${where}.name`),
    parts
  }
}

function readFit(value: unknown, where: string): AtlasBuildFit {
  const from = fields(value, where, FIT)
  const some = <T extends string>(known: readonly T[]) => {
    return (items: unknown, at: string): readonly T[] => {
      const read = list(items, at, known.length, (item, one) => oneOf(item, one, known))
      return read.length > 0 ? read : refuse(at, 'is empty')
    }
  }
  return {
    goals: some(ATLAS_GOALS)(from.goals, `${where}.goals`),
    ...maybe(from, 'damage', where, some(ATLAS_DAMAGE)),
    ...maybe(from, 'defence', where, some(ATLAS_DEFENCE)),
    ...maybe(from, 'clear', where, (one, at) => oneOf(one, at, ATLAS_CLEAR)),
    ...maybe(from, 'survival', where, (one, at) => oneOf(one, at, ATLAS_SURVIVAL)),
    ...maybe(from, 'company', where, (one, at) => oneOf(one, at, ATLAS_COMPANY))
  }
}

export function readSegment(
  trees: readonly AtlasPackageTree[],
  value: unknown,
  where: string
): AtlasSegment {
  const from = fields(value, where, ['id', 'tree', 'fit', ...PART])
  const tree = treeNamed(trees, from.tree, `${where}.tree`)
  const part = readPart(from, where)
  noTwins(part.steps, `${where}.steps`, ({ point }) => point)
  const wrong = part.steps.find((step) => !isKnownOption(tree, step))
  if (wrong || part.steps.length === 0) {
    return refuse(
      `${where}.steps`,
      wrong ? `point ${wrong.point} or its option is not in the tree` : 'is empty'
    )
  }
  return {
    ...part,
    id: matching(from.id, `${where}.id`, SLUG),
    tree: tree.id,
    ...maybe(from, 'fit', where, readFit)
  }
}
