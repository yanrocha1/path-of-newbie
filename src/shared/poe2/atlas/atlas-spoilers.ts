import { calledNames } from '../atlas-tools/atlas-words'
import type { Poe2TreeNodeKind } from '../tree'
import type { AtlasWhy } from './atlas-build-types'
import type {
  AtlasNode,
  AtlasPackage,
  AtlasPackagePoint,
  AtlasPart,
  AtlasPlan,
  AtlasPointKind,
  AtlasText,
  AtlasTree
} from './atlas-types'

/** Empty when it is hidden. */
export function textWithin(text: AtlasText | undefined, spoilers: boolean): string {
  if (!text) {
    return ''
  }
  // One the file no longer says has only its neutral words.
  return (spoilers || text.safe === true ? text.text : '') || (text.neutral ?? '')
}

const secret = (name: AtlasText, spoilers: boolean): { codeHidden?: true } =>
  spoilers || name.safe === true ? {} : { codeHidden: true }

const DRAWN_AS: Record<AtlasPointKind, Poe2TreeNodeKind> = {
  start: 'class-start',
  free: 'small',
  small: 'small',
  notable: 'notable',
  choice: 'keystone'
}

function pointWithin(point: AtlasPackagePoint, spoilers: boolean): AtlasNode {
  let hides = false
  const shown = (text: AtlasText): string => {
    const words = textWithin(text, spoilers)
    hides ||= words === ''
    return words
  }
  const all = (texts: readonly AtlasText[]): readonly string[] => texts.map(shown).filter(Boolean)
  const { id, x, y, edges, requires, level, icon, iconTells } = point
  const node = {
    id,
    x,
    y,
    edges,
    point: point.point,
    kind: DRAWN_AS[point.point],
    name: shown(point.name),
    stats: all(point.effects),
    options: point.options.map((option) => {
      const stats = all(option.effects)
      return {
        id: option.id,
        ...secret(option.name, spoilers),
        name: shown(option.name),
        stats,
        ...(stats.length < option.effects.length ? { hides: true as const } : {})
      }
    }),
    ...(requires ? { requires: shown(requires) } : {}),
    ...(requires?.neutral && secret(requires, spoilers).codeHidden
      ? { requiresMore: true as const }
      : {}),
    ...(level === undefined ? {} : { level }),
    ...(icon === undefined || (iconTells && secret(point.name, spoilers).codeHidden)
      ? {}
      : { icon })
  }
  return hides ? { ...node, hides } : node
}

/**
 * The only trees the screen gets. A hidden name is not in them, so no drawing, hint, search or
 * label read aloud can show it. A text nobody marked as safe is hidden.
 */
export function atlasWithin(atlas: AtlasPackage, spoilers: boolean): readonly AtlasTree[] {
  const { version, language, textLanguage = language, source } = atlas
  return atlas.trees.map((tree) => {
    const nodes = Object.values(tree.nodes)
    const across = nodes.map(({ x }) => x)
    const down = nodes.map(({ y }) => y)
    return {
      schemaVersion: 1,
      version,
      language,
      textLanguage,
      source,
      id: tree.id,
      kind: tree.kind,
      points: tree.points,
      ...(tree.pointsUnknown ? { pointsUnknown: true as const } : {}),
      ...(tree.icon === undefined ? {} : { icon: tree.icon }),
      ...(tree.bends === undefined ? {} : { bends: tree.bends }),
      starts: tree.starts,
      name: textWithin(tree.name, spoilers),
      ...secret(tree.name, spoilers),
      bounds: {
        minX: Math.min(...across),
        minY: Math.min(...down),
        maxX: Math.max(...across),
        maxY: Math.max(...down)
      },
      nodes: Object.fromEntries(nodes.map((node) => [node.id, pointWithin(node, spoilers)]))
    }
  })
}

/** A hidden text is empty; one that was never there is null. */
export type AtlasShownStep = {
  readonly point: number
  readonly option: string | null
  readonly reason: string | null
  readonly gate: string | null
  readonly onTheWay: boolean
}

export type AtlasShownPart = {
  readonly title: string
  readonly goal: string | null
  readonly warning: string | null
  readonly why: readonly AtlasWhy[]
  readonly opinion: boolean
  readonly steps: readonly AtlasShownStep[]
}

export function partWithin(part: AtlasPart, spoilers: boolean): AtlasShownPart {
  const shown = (text: AtlasText | undefined): string | null =>
    text ? textWithin(text, spoilers) : null
  return {
    title: textWithin(part.title, spoilers),
    goal: shown(part.goal),
    warning: shown(part.warning),
    why: part.why ?? [],
    opinion: part.opinion === true,
    steps: part.steps.map((step) => ({
      point: step.point,
      option: step.option ?? null,
      reason: shown(step.reason),
      gate: shown(step.gate),
      onTheWay: step.onTheWay === true
    }))
  }
}

export function planPartsWithin(
  plan: AtlasPlan | null,
  spoilers: boolean
): readonly AtlasShownPart[] {
  return plan?.parts.map((part) => partWithin(part, spoilers)) ?? []
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Points whose name, effect or option has every word. Give it a tree of `atlasWithin`. By any name
 *  of the tree itself, those that speak of it or, when none does, its big ones. `twins`: the same
 *  tree in other languages, which find its points too. */
export function findAtlasPoints(
  tree: AtlasTree,
  asked: string,
  twins: readonly AtlasTree[] = []
): readonly AtlasNode[] {
  const found = new Set([tree, ...twins].flatMap((one) => foundIn(one, asked)).map(({ id }) => id))
  return Object.values(tree.nodes).filter(({ id }) => found.has(id))
}

function foundIn(tree: AtlasTree, asked: string): readonly AtlasNode[] {
  const called = calledNames(tree.icon)
  if (!called.includes(plain(asked).trim())) {
    return pointsWith(tree, asked)
  }
  const speaking = new Set(called.flatMap((name) => pointsWith(tree, name)))
  return Object.values(tree.nodes).filter((node) =>
    speaking.size > 0 ? speaking.has(node) : node.point === 'notable' || node.point === 'choice'
  )
}

function pointsWith(tree: AtlasTree, asked: string): readonly AtlasNode[] {
  const words = plain(asked).split(/\s+/).filter(Boolean)
  if (words.length === 0) {
    return []
  }
  return Object.values(tree.nodes).filter((node) => {
    const options = node.options.flatMap(({ name, stats }) => [name, ...stats])
    const text = plain([node.name, ...node.stats, ...options].join('\n'))
    return words.every((word) => text.includes(word))
  })
}
