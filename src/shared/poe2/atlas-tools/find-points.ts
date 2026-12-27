import { connectedPoints, planSteps, pointsUsed } from '../atlas/atlas-paths'
import { atlasReach } from '../atlas/atlas-reach'
import type { AtlasPlan, AtlasTree } from '../atlas/atlas-types'
import {
  plainText,
  similarNames,
  textOf,
  treeNamed,
  type AtlasShown,
  type FoundPoint
} from './atlas-words'
import type { NowInTree } from './ready-routes'

export type AtlasNow = AtlasShown & {
  readonly nowIn: (tree: string) => NowInTree & { readonly plan: AtlasPlan | null }
}

const MOST_POINTS = 40
const MOST_LETTERS = 9_000
const LONGEST_EFFECT = 220

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').slice(0, LONGEST_EFFECT)
const callTree = (tree: AtlasTree): string => (tree.kind === 'main' ? 'main' : tree.name || tree.id)

/** `path`: every point to place to get there, in order. */
function lineOf(
  { tree, node }: FoundPoint,
  way: readonly number[] | null,
  isPlaced: boolean,
  inRoute: boolean
): string {
  const options = node.options.map(
    ({ name, stats }, index) =>
      `${index + 1}) ${name || 'hidden name'}${stats.length > 0 ? `: ${oneLine(stats.join('; '))}` : ''}`
  )
  return [
    `#${node.id} ${node.name || '(hidden by spoilers)'}`,
    callTree(tree),
    ...(node.point === 'small' ? [] : [node.point]),
    isPlaced
      ? 'PLACED'
      : way
        ? `costs ${pointsUsed(tree, way)}${way.length > 1 ? `, path ${way.map((id) => `#${id}`).join(' ')}` : ''}`
        : 'no path',
    ...(inRoute ? ['in the route'] : []),
    ...(node.stats.length > 0 ? [node.stats.map(oneLine).join(' / ')] : []),
    ...(node.hides ? ['part of it is hidden from the player too'] : []),
    ...(options.length > 0
      ? [`options: ${options.join('; ')}`]
      : node.point === 'choice'
        ? ['options: the app does not have them; the game shows them']
        : [])
  ].join(' | ')
}

const totalOf = (tree: AtlasTree): string =>
  tree.kind === 'main' || !tree.pointsUnknown
    ? `${pointsUsed(
        tree,
        Object.values(tree.nodes).map(({ id }) => id)
      )} points${tree.pointsUnknown ? '' : `, of which the player can have ${tree.points}`}`
    : `${pointsUsed(
        tree,
        Object.values(tree.nodes).map(({ id }) => id)
      )} points; how many the game gives is not known`

/** What `find_atlas_points` answers. A mechanic's name alone gives its big points, the nearest first. */
export function findPoints(now: AtlasNow, asked: { text: string; tree: string }): string {
  const { text, tree: said } = asked
  const inTree = said ? treeNamed(now, said) : undefined
  if (said && !inTree) {
    return `There is no tree "${oneLine(said)}". The trees are: ${now.mine.map(callTree).join(', ')}.`
  }
  const whole = text ? treeNamed(now, text) : inTree
  const isWhole = whole !== undefined && (!text || !inTree || whole === inTree)
  const trees = isWhole ? [whole] : inTree ? [inTree] : now.mine
  const all = trees.flatMap((tree) =>
    Object.values(tree.nodes)
      .filter(({ point }) => point !== 'start')
      .map((node): FoundPoint => ({ tree, node }))
  )
  const words = plainText(text).split(' ').filter(Boolean)
  const having = (least: number): readonly FoundPoint[] =>
    all.filter((one) => {
      const has = textOf(now, one)
      return words.filter((word) => has.includes(word)).length >= least
    })
  const isBig = ({ node }: FoundPoint): boolean =>
    node.point === 'notable' || node.point === 'choice'
  const exact = isWhole ? all.filter(isBig) : having(words.length)
  const found = exact.length > 0 || words.length < 2 ? exact : having(words.length - 1)
  if (found.length === 0) {
    const alike = similarNames(now, text, inTree?.id)
    return `No point has "${oneLine(text)}" in a name or effect the player can see.${alike.length > 0 ? ` Names like it: ${alike.join('; ')}.` : ''}`
  }
  const reaches = new Map(
    trees.map((tree) => {
      const { placed, plan } = now.nowIn(tree.id)
      const steps = new Set(planSteps(plan).map(({ point }) => point))
      return [
        tree.id,
        { placed: new Set(placed), steps, reach: atlasReach(tree, connectedPoints(tree, placed)) }
      ]
    })
  )
  const sorted = found
    .map((one) => {
      const { placed, steps, reach } = reaches.get(one.tree.id)!
      const way = reach.wayTo(one.node.id)
      const cost = way ? pointsUsed(one.tree, way) : Infinity
      return { one, way, cost, isPlaced: placed.has(one.node.id), inRoute: steps.has(one.node.id) }
    })
    .toSorted((a, b) => Number(isBig(b.one)) - Number(isBig(a.one)) || a.cost - b.cost)
  const lines: string[] = []
  let room = MOST_LETTERS
  for (const { one, way, isPlaced, inRoute } of sorted.slice(0, MOST_POINTS)) {
    const line = lineOf(one, way, isPlaced, inRoute)
    room -= line.length
    if (room < 0) {
      break
    }
    lines.push(line)
  }
  return [
    ...trees
      .slice(0, isWhole || inTree ? 1 : 0)
      .map(
        (tree) =>
          `${callTree(tree)}: ${totalOf(tree)}. Placed: ${pointsUsed(tree, now.nowIn(tree.id).placed)}.`
      ),
    ...lines,
    ...(lines.length < sorted.length
      ? [`${sorted.length - lines.length} more: search for something narrower.`]
      : [])
  ].join('\n')
}
