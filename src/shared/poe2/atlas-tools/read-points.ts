import type { AtlasNode, AtlasText, AtlasTree } from '../atlas/atlas-types'
import { plainText, pointsNamed, similarNames, treeNamed } from './atlas-words'
import type { Around, RouteWish } from './make-route'
import type { WantedPoint } from './route-maker'

const LONGEST_WHY = 300
export const line = (text: string): string =>
  text
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, LONGEST_WHY)
export const quoted = (text: string): string => `"${line(text).slice(0, 80)}"`

export const nameOfTree = (tree: AtlasTree): string =>
  tree.kind === 'main' ? 'main' : tree.name || tree.id
export const pointName = (node: AtlasNode | undefined, id: number): string =>
  node?.name ? `${node.name} (#${id})` : `#${id}`

type Found = WantedPoint & { readonly tree: string }

/** The points the AI asked for, by any of their names, and every mistake in them. */
export function readPoints(
  around: Around,
  asked: RouteWish['points'],
  notes: string[]
): { readonly found: readonly Found[]; readonly wrong: readonly string[] } {
  const wrong: string[] = []
  const found: Found[] = []
  const text = (said: string): AtlasText | undefined => {
    const own = line(said)
    return own ? { text: own, ...(around.isSafe(own) ? { safe: true as const } : {}) } : undefined
  }
  for (const { point, tree: said, option, why } of asked) {
    const tree = said ? treeNamed(around, said) : undefined
    if (said && !tree) {
      wrong.push(`there is no tree ${quoted(said)}`)
      continue
    }
    const all = pointsNamed(around, point, tree?.id)
    if (all.length === 0) {
      const elsewhere = tree ? pointsNamed(around, point)[0] : undefined
      const alike = similarNames(around, point, tree?.id)
      wrong.push(
        elsewhere
          ? `${quoted(point)} is in the ${nameOfTree(elsewhere.tree)} tree`
          : `there is no point ${quoted(point)}${alike.length > 0 ? ` (names like it: ${alike.join('; ')})` : ''}`
      )
      continue
    }
    const effects = new Set(all.map((one) => `${one.tree.id} ${plainText(one.node.stats.join())}`))
    if (effects.size > 1) {
      wrong.push(
        `${all.length} points are called ${quoted(point)}: say which by its number, ${all.map((one) => `#${one.node.id} in ${nameOfTree(one.tree)}`).join(', ')}`
      )
      continue
    }
    const taken = new Set(found.map((one) => one.point))
    const one = all.find(({ node }) => !taken.has(node.id)) ?? all[0]!
    const before = found.find((each) => each.tree === one.tree.id && each.point === one.node.id)
    const choice = option ? optionOf(around, one.tree, one.node, option) : undefined
    if (choice === null) {
      if (one.node.options.length > 0) {
        wrong.push(
          `${pointName(one.node, one.node.id)} has no option ${quoted(option)}; it has: ${one.node.options.map(({ name }, at) => `${at + 1}) ${name || 'hidden name'}`).join('; ')}`
        )
        continue
      }
      notes.push(
        `The app does not have the options of ${pointName(one.node, one.node.id)}: ${quoted(option)} was not checked, so the player reads it only in your "why".`
      )
    }
    if (before) {
      if (choice && before.option !== choice) {
        notes.push(`${pointName(one.node, one.node.id)} came twice: the first option stayed.`)
      }
      continue
    }
    const reason = text(why)
    found.push({
      tree: one.tree.id,
      point: one.node.id,
      ...(choice ? { option: choice } : {}),
      ...(reason ? { reason } : {})
    })
  }
  return { found, wrong }
}

/** Null when the point does not list it. */
function optionOf(
  { other }: Around,
  tree: AtlasTree,
  node: AtlasNode,
  said: string
): string | null {
  const words = plainText(said)
  const twin = other.find(({ id }) => id === tree.id)?.nodes[String(node.id)]
  const at = node.options.findIndex(
    ({ id, name }, index) =>
      words === String(index + 1) ||
      words === plainText(id) ||
      (words !== '' &&
        [name, twin?.options[index]?.name ?? ''].some((one) => plainText(one) === words))
  )
  return node.options[at]?.id ?? null
}
