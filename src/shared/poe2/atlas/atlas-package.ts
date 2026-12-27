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
  LANGUAGE,
  Refused,
  refuse,
  fields,
  list,
  listOrNone,
  whole,
  place,
  pointId,
  oneOf,
  matching,
  words,
  text,
  maybe,
  noTwins,
  type Fields
} from './atlas-file-fields'
import { isKnownOption, stepsProblem } from './atlas-steps-check'
import type {
  AtlasBend,
  AtlasPackage,
  AtlasPackagePoint,
  AtlasPackageTree,
  AtlasPart,
  AtlasRoute,
  AtlasSegment,
  AtlasStep
} from './atlas-types'

export const ATLAS_PACKAGE_FORMAT = 'path-of-newbie/atlas-package'
export const ATLAS_PACKAGE_FILE = 'atlas.json'
export const ATLAS_PACKAGE_MAX_BYTES = 4 * 1024 * 1024

const MOST = {
  trees: 20,
  nodes: 3000,
  edges: 40,
  bends: 6000,
  effects: 30,
  options: 12,
  routes: 50,
  segments: 200,
  parts: 40,
  steps: 1000
} as const
/** The usual distance between neighbours in the passive tree, whose drawing this reuses. */
const NEIGHBOUR_DISTANCE = 330
/** Farther than this the map cannot draw: it is what a file with places too close together gives. */
const FARTHEST_DRAWN = 10_000_000

const KINDS = ['start', 'free', 'choice', 'notable', 'small'] as const
const FILE = 'format schema version language source trees routes segments'.split(' ')
const POINT = 'id x y kind name effects edges options requires level icon iconTells'.split(' ')
const TREE = 'id kind name points icon nodes bends'.split(' ')
const PART = 'title goal warning steps'.split(' ')
const FIT = 'goals damage defence clear survival company'.split(' ')
const TREE_KINDS = ['main', 'mechanic'] as const

function readPoint(value: unknown, where: string): AtlasPackagePoint {
  const from = fields(value, where, POINT)
  const options = listOrNone(from.options, `${where}.options`, MOST.options, (option, at) => {
    const own = fields(option, at, ['id', 'name', 'effects'])
    return {
      id: matching(own.id, `${at}.id`, SLUG),
      name: text(own.name, `${at}.name`),
      effects: listOrNone(own.effects, `${at}.effects`, MOST.effects, text)
    }
  })
  return {
    id: pointId(from.id, `${where}.id`),
    x: place(from.x, `${where}.x`),
    y: place(from.y, `${where}.y`),
    point: oneOf(from.kind, `${where}.kind`, KINDS),
    name: text(from.name, `${where}.name`),
    effects: listOrNone(from.effects, `${where}.effects`, MOST.effects, text),
    edges: list(from.edges, `${where}.edges`, MOST.edges, pointId),
    options: noTwins(options, `${where}.options`, ({ id }) => id),
    ...maybe(from, 'requires', where, text),
    ...maybe(from, 'level', where, (level, at) => whole(level, at, 0, 1000)),
    ...maybe(from, 'icon', where, (icon, at) => matching(icon, at, SLUG)),
    ...maybe(from, 'iconTells', where, (tells, at) => oneOf(tells, at, [true]))
  }
}

/** Every edge on both of its points, whichever end the file has it on. */
function joined(
  points: readonly AtlasPackagePoint[],
  where: string
): ReadonlyMap<number, ReadonlySet<number>> {
  const edges = new Map(points.map(({ id }) => [id, new Set<number>()]))
  for (const [index, point] of points.entries()) {
    for (const other of point.edges) {
      const back = edges.get(other)
      if (!back || other === point.id) {
        const why = back ? 'goes to itself' : 'goes to a point that is not in the tree'
        return refuse(`${where}[${index}].edges`, `${other} ${why}`)
      }
      edges.get(point.id)?.add(other)
      back.add(point.id)
    }
  }
  return edges
}

/** The file's places can be in any unit: the map needs neighbours at the tree's usual distance. */
function drawingScale(
  points: readonly AtlasPackagePoint[],
  edges: ReadonlyMap<number, ReadonlySet<number>>
): number {
  const byId = new Map(points.map((point) => [point.id, point]))
  const lengths = points
    .flatMap(({ id, x, y }) =>
      [...(edges.get(id) ?? [])].map((other) => {
        const end = byId.get(other)
        return end ? Math.hypot(end.x - x, end.y - y) : 0
      })
    )
    .filter((length) => length > 0)
    .sort((a, b) => a - b)
  const middle = lengths[Math.floor(lengths.length / 2)]
  return middle ? NEIGHBOUR_DISTANCE / middle : 1
}

function readBend(
  value: unknown,
  where: string,
  edges: ReadonlyMap<number, ReadonlySet<number>>,
  scale: number
): AtlasBend {
  const parts = list(value, where, 3, place)
  const [from, to, radius] = parts
  if (from === undefined || to === undefined || radius === undefined || radius === 0) {
    return refuse(where, 'must be two points and a radius')
  }
  return edges.get(from)?.has(to)
    ? [from, to, radius * scale]
    : refuse(where, 'is between two points with no line')
}

function readTree(value: unknown, where: string): AtlasPackageTree {
  const from = fields(value, where, TREE)
  const at = `${where}.nodes`
  const points = noTwins(list(from.nodes, at, MOST.nodes, readPoint), at, ({ id }) => id)
  const starts = points.filter(({ point }) => point === 'start').map(({ id }) => id)
  if (starts.length === 0) {
    return refuse(at, 'no point has the kind "start"')
  }
  const edges = joined(points, at)
  const scale = drawingScale(points, edges)
  const drawn = (value: number, index: number): number => {
    const place = Math.round(value * scale)
    return Math.abs(place) <= FARTHEST_DRAWN
      ? place
      : refuse(`${at}[${index}]`, 'its place is out of proportion with the distance between points')
  }
  const costing = points.filter(({ point }) => point !== 'start' && point !== 'free').length
  return {
    id: matching(from.id, `${where}.id`, SLUG),
    kind: oneOf(from.kind, `${where}.kind`, TREE_KINDS),
    name: text(from.name, `${where}.name`),
    ...(from.points === undefined
      ? { points: Math.max(1, costing), pointsUnknown: true as const }
      : { points: whole(from.points, `${where}.points`, 1, MOST.nodes) }),
    ...maybe(from, 'icon', where, (icon, at) => matching(icon, at, SLUG)),
    ...maybe(from, 'bends', where, (bends, at) =>
      list(bends, at, MOST.bends, (bend, one) => readBend(bend, one, edges, scale))
    ),
    starts,
    nodes: Object.fromEntries(
      points.map((point, index) => [
        point.id,
        {
          ...point,
          x: drawn(point.x, index),
          y: drawn(point.y, index),
          edges: [...(edges.get(point.id) ?? [])]
        }
      ])
    )
  }
}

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

function readRoute(trees: readonly AtlasPackageTree[], value: unknown, where: string): AtlasRoute {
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

function readSegment(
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

export type AtlasPackageResult =
  | { readonly ok: true; readonly atlas: AtlasPackage }
  /** Where in the file and why, for who made it. Never shown to the player. */
  | { readonly ok: false; readonly problem: string }

/**
 * Checks the Atlas file as something from outside. Everything is copied piece by piece, so nothing
 * the types do not name gets through, and one wrong piece refuses the whole file.
 */
export function readAtlasPackage(written: string): AtlasPackageResult {
  try {
    const from = fields(JSON.parse(written), 'file', FILE)
    if (from.format !== ATLAS_PACKAGE_FORMAT || from.schema !== 1) {
      return refuse('format', `must be "${ATLAS_PACKAGE_FORMAT}" with schema 1`)
    }
    const named = ({ id }: { id: string }): string => id
    const trees = noTwins(list(from.trees, 'trees', MOST.trees, readTree), 'trees', named)
    if (trees.filter(({ kind }) => kind === 'main').length !== 1) {
      return refuse('trees', 'exactly one must have the kind "main"')
    }
    const routes = listOrNone(from.routes, 'routes', MOST.routes, (route, at) =>
      readRoute(trees, route, at)
    )
    const segments = listOrNone(from.segments, 'segments', MOST.segments, (segment, at) =>
      readSegment(trees, segment, at)
    )
    return {
      ok: true,
      atlas: {
        version: words(from.version, 'version').slice(0, 20),
        language: matching(from.language, 'language', LANGUAGE),
        source: words(from.source, 'source'),
        // The main one is always the first the screen offers.
        trees: [...trees].sort((a, b) => Number(b.kind === 'main') - Number(a.kind === 'main')),
        routes: noTwins(routes, 'routes', named),
        segments: noTwins(segments, 'segments', named)
      }
    }
  } catch (error) {
    if (error instanceof Refused || error instanceof SyntaxError) {
      return { ok: false, problem: error.message }
    }
    throw error
  }
}
