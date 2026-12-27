import { planSteps, pointsUsed } from '../atlas/atlas-paths'
import type {
  AtlasNode,
  AtlasPackage,
  AtlasPart,
  AtlasPlan,
  AtlasStep,
  AtlasText,
  AtlasTree
} from '../atlas/atlas-types'
import { planName } from '../atlas/atlas-plan-text'
import { plainText, pointsNamed, similarNames, treeNamed } from './atlas-words'
import type { AtlasNow } from './find-points'
import { mainTreeOf, recommendedIn, worthIn, type AppLanguage } from './ready-routes'
import { makeRoute, type RouteMade, type WantedPoint } from './route-maker'

export type RouteWish = {
  readonly name: string
  readonly why: string
  /** The most important first, in any tree. */
  readonly points: readonly {
    readonly point: string
    readonly tree: string
    readonly option: string
    readonly why: string
  }[]
  /** Trees to put whole in the route, also without a point of theirs above. */
  readonly trees: readonly string[]
  /** Trees whose route goes out. */
  readonly drop: readonly string[]
  readonly limits: readonly { readonly tree: string; readonly points: number }[]
  /** Not a new route: the one before. */
  readonly back: boolean
}

export type RouteDone = {
  readonly name: AtlasText
  readonly why?: AtlasText
  /** Every tree of the route, also the ones that stayed as they were. */
  readonly plans: Readonly<Record<string, AtlasPlan>>
  readonly changed: readonly string[]
  /** What the AI reads of it. */
  readonly told: string
}

export type RouteResult =
  | { readonly ok: true; readonly route: RouteDone }
  | { readonly ok: false; readonly told: string }

type Around = AtlasNow & {
  /** For the recommended order and what each point gives. */
  readonly english: AtlasPackage
  readonly language: AppLanguage
  /** Whether a text of the AI may show with spoilers off. */
  readonly isSafe: (text: string) => boolean
}

const LONGEST_WHY = 300
const MOST_TOLD = 12

const line = (text: string): string =>
  text
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, LONGEST_WHY)
const quoted = (text: string): string => `"${line(text).slice(0, 80)}"`

const TO_FILL: Record<AppLanguage, string> = {
  pt: 'Depois, o resto da árvore',
  en: 'Then, the rest of the tree'
}

const nameOfTree = (tree: AtlasTree): string =>
  tree.kind === 'main' ? 'main' : tree.name || tree.id
const pointName = (node: AtlasNode | undefined, id: number): string =>
  node?.name ? `${node.name} (#${id})` : `#${id}`

type Found = WantedPoint & { readonly tree: string }

function readPoints(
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

const partsOf = (made: RouteMade, language: AppLanguage): readonly AtlasPart[] => [
  ...(made.first.length > 0 ? [{ opinion: true as const, steps: made.first }] : []),
  ...(made.after.length > 0
    ? [
        {
          ...(made.first.length > 0
            ? { title: { text: TO_FILL[language], safe: true as const } }
            : {}),
          steps: made.after
        }
      ]
    : [])
]

/** What `make_atlas_route` does: the app links, orders and counts; nothing the player placed is lost.
 *  `only`: the one tree the player asked for, so a wish that touches another makes nothing. */
export function routeFromWish(around: Around, wish: RouteWish, only?: string): RouteResult {
  const notes: string[] = []
  const { found, wrong: wrongPoints } = readPoints(around, wish.points, notes)
  const wrong = [...wrongPoints]
  const named = (all: readonly string[]): readonly AtlasTree[] =>
    all.flatMap((said) => {
      const tree = treeNamed(around, said)
      if (!tree) {
        wrong.push(
          `there is no tree ${quoted(said)}; the trees are ${around.mine.map(nameOfTree).join(', ')}`
        )
      }
      return tree ?? []
    })
  const wholes = named(wish.trees)
  const dropped = new Set(named(wish.drop).map(({ id }) => id))
  const limits = new Map(
    wish.limits.flatMap(({ tree, points }) => named([tree]).map(({ id }) => [id, points] as const))
  )
  if (wrong.length > 0) {
    return {
      ok: false,
      told: `No route was made: ${wrong.join('. ')}. Correct them and call again.`
    }
  }
  // The main tree ahead, and then as they were said: the card begins with the first.
  const said = [...wholes.map(({ id }) => id), ...found.map(({ tree }) => tree), ...limits.keys()]
  const placeOf = ({ id, kind }: AtlasTree): number => (kind === 'main' ? -1 : said.indexOf(id))
  const wanted = around.mine
    .filter(({ id }) => !dropped.has(id) && said.includes(id))
    .toSorted((a, b) => placeOf(a) - placeOf(b))
  const one = around.mine.find(({ id }) => id === only)
  if (one && (dropped.size > 0 || wanted.length !== 1 || wanted[0] !== one)) {
    const name = nameOfTree(one)
    return {
      ok: false,
      told: `No route was made: the player asked only for the ${name} tree. Call again with "trees": "${name}" or points of that tree, nothing of another tree and no "drop".`
    }
  }
  if (wanted.length === 0 && dropped.size === 0) {
    return { ok: false, told: 'No route was made: say at least one point, or one tree.' }
  }
  const plans: Record<string, AtlasPlan> = {}
  for (const { id } of around.mine) {
    const { plan } = around.nowIn(id)
    if (plan && !dropped.has(id)) {
      plans[id] = plan
    }
  }
  const name = routeName(around, wish.name, wanted)
  const lines: string[] = []
  for (const tree of wanted) {
    const english = around.english.trees.find(({ id }) => id === tree.id)
    const isMain = english !== undefined && mainTreeOf(around.english) === english
    const limit = limits.get(tree.id)
    const now = around.nowIn(tree.id)
    const made = makeRoute(tree, {
      ...now,
      wanted: found.filter((one) => one.tree === tree.id),
      inOrder: isMain ? recommendedIn(english, around.language).points : [],
      rest: worthIn(english),
      ...(limit === undefined ? {} : { limit })
    })
    const steps = [...made.first, ...made.after]
    if (steps.length > 0) {
      plans[tree.id] = {
        tree: tree.id,
        name,
        origin: 'chat',
        parts: partsOf(made, around.language)
      }
    }
    lines.push(tellTree(tree, made, steps, new Set(found.map(({ point }) => point))))
  }
  for (const id of dropped) {
    const tree = around.mine.find((one) => one.id === id)
    lines.push(`${tree ? nameOfTree(tree) : id}: out of the route.`)
  }
  if (Object.values(plans).every((plan) => planSteps(plan).length === 0)) {
    return {
      ok: false,
      told: ['No route was made: it would have no step left.', ...lines].join('\n')
    }
  }
  const changed = [...wanted.map(({ id }) => id).filter((id) => plans[id]), ...dropped]
  const why = line(wish.why)
  return {
    ok: true,
    route: {
      name,
      ...(why
        ? { why: { text: why, ...(around.isSafe(why) ? { safe: true as const } : {}) } }
        : {}),
      plans,
      changed,
      told: [...lines, ...notes].join('\n')
    }
  }
}

/** A name with a word the Atlas hides shows as the trees it is of. */
function routeName(around: Around, said: string, trees: readonly AtlasTree[]): AtlasText {
  const own = planName(said)
  const mechanics = trees.filter(({ kind }) => kind === 'mechanic').map(({ name }) => name)
  const of = mechanics.filter(Boolean).join(' + ')
  const neutral =
    around.language === 'pt' ? `Rota ${of ? `de ${of}` : 'do Atlas'}` : `${of || 'Atlas'} route`
  return own && around.isSafe(own)
    ? { text: own, safe: true }
    : own
      ? { text: own, neutral }
      : { text: neutral, safe: true }
}

function tellTree(
  tree: AtlasTree,
  made: RouteMade,
  steps: readonly AtlasStep[],
  asked: ReadonlySet<number>
): string {
  const count = (some: readonly AtlasStep[]): number =>
    pointsUsed(
      tree,
      some.map(({ point }) => point)
    )
  // Numbered as on the map: what the game gives has no number.
  const named = (step: AtlasStep, at: number): string => {
    const { point, onTheWay } = step
    const number = count([step]) > 0 ? `${count(steps.slice(0, at + 1))}.` : 'free:'
    return `${number} ${pointName(tree.nodes[String(point)], point)}${onTheWay ? ' (on the way)' : asked.has(point) ? '*' : ''}`
  }
  const more = count(steps.slice(MOST_TOLD))
  const out = made.leftOut.map(
    ({ point, why, cost }) =>
      `${pointName(tree.nodes[String(point)], point)}${why === 'no-room' ? ` (needs ${cost})` : ' (no path)'}`
  )
  return [
    `${nameOfTree(tree)}: ${made.cost} points${tree.pointsUnknown ? '' : ` of ${tree.points}`}, in this order: ${steps.slice(0, MOST_TOLD).map(named).join(' ')}${more > 0 ? ` and ${more} more` : ''}.`,
    ...(out.length > 0 ? [`DID NOT FIT in ${nameOfTree(tree)}: ${out.join(', ')}.`] : [])
  ].join(' ')
}
