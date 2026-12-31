import { playedSkill } from '../../../shared/poe2/engine/shown-numbers'
import {
  attributeOfPoint,
  fileSlot,
  gemsIn,
  savedSelection,
  wornItem,
  type Poe2Build
} from '../../../shared/poe2/build'
import { uncountedRewards } from '../../../shared/poe2/build/campaign-rewards'
import type {
  Poe2EnginePhaseSnapshot,
  Poe2NodeValues,
  Poe2PlanNode,
  Poe2UpgradeGain
} from '../../../shared/poe2/engine'
import {
  ITEM_SLOTS,
  type HighlightTarget,
  type ItemSlot
} from '../../../shared/poe2/highlight-targets'
import type { SwapAttribute, SwapCard, SwapPiece } from '../../../shared/poe2/swap'
import { parsePobItemText } from '../build/pob-item-parser'
import { ATTRIBUTE_OF, fileGroup } from '../swap/step-xml'
import { comparedNumbers } from '../swap/swap-numbers'
import { itemPiece } from '../swap/swap-plan'
import { worseNumbers, type SwapWatched } from '../swap/swap-watch'
import { feelOf, givesLittle, moreThan } from './plan-feel'
import type { PlannedStep } from './plan-small-steps'

export type StepReading = {
  readonly reading: Poe2EnginePhaseSnapshot
  readonly watched: SwapWatched
}

export type StepSides = {
  /** The build with the steps before this one, and with it. */
  readonly xml: string
  readonly build: Poe2Build
  readonly next: Poe2Build
  readonly before: StepReading
  readonly after: StepReading
  /** What the steps before this one gave; null for the first. */
  readonly gainBefore: Poe2UpgradeGain | null
  readonly measured: Poe2NodeValues['measured']
  /** The one the main skill uses. */
  readonly weaponSet: 1 | 2
  readonly manaCosts: ReadonlyMap<number, number | null>
  readonly stoppers: ReadonlySet<string>
}

const MOST_PLACES = 3

type Pieces = {
  readonly out: SwapPiece[]
  readonly in: SwapPiece[]
  readonly places: HighlightTarget[]
}

function nodePiece(node: Poe2PlanNode, attribute: SwapAttribute | null): SwapPiece {
  return attribute
    ? { kind: 'attribute', name: node.name, attribute }
    : { kind: 'point', name: node.name }
}

/** Every change of the step with the names the person knows, the biggest things first. */
function piecesOf(step: PlannedStep, { xml, build }: StepSides): Pieces {
  const selection = savedSelection(build)
  const slotOf = (place: string): ItemSlot | undefined =>
    ITEM_SLOTS.find((slot) => fileSlot(selection, slot) === place)
  const found: Pieces = { out: [], in: [], places: [] }
  const put = (out: SwapPiece | null, piece: SwapPiece): void => {
    if (out) {
      found.out.push(out)
    }
    found.in.push(piece)
  }
  for (const { slot: place } of step.pieces) {
    const raw = step.changes.items.find((item) => item.slot === place)?.raw ?? ''
    const item = parsePobItemText('new', raw)
    const slot = slotOf(place)
    const kind = slot ? 'item' : 'jewel'
    const worn = slot && wornItem(build, selection, slot)
    const where = slot ? { slot } : {}
    put(worn ? { kind, ...itemPiece(worn), ...where } : null, {
      kind,
      ...itemPiece(item),
      ...where,
      lines: item.lines
    })
    if (slot) {
      found.places.push(`item:${slot}`)
    }
  }
  const gems = gemsIn(build, selection.skillSetId)
  for (const { group, skill, out, in: added } of step.supports) {
    const gem = gems.find((one) => one.group === fileGroup(xml, group))
    const where = { kind: 'support', skill: gem?.name ?? skill } as const
    put(out === null ? null : { ...where, name: out }, { ...where, name: added })
    if (gem) {
      found.places.push(`gem:${gem.id}`)
    }
  }
  for (const { group, quality } of step.changes.gems) {
    const gem = gems.find((one) => one.group === fileGroup(xml, group))
    if (gem && quality !== undefined) {
      const where = { kind: 'quality', name: gem.name } as const
      put({ ...where, quality: gem.quality ?? 0 }, { ...where, quality })
      found.places.push(`gem:${gem.id}`)
    }
  }
  if (step.anoint) {
    const { out, in: name, stats, recipe } = step.anoint
    const where = { kind: 'anoint', slot: 'amulet' } as const
    put(out === null ? null : { ...where, name: out }, { ...where, name, lines: stats, recipe })
    found.places.push('item:amulet')
  }
  for (const { slot: place, out, in: name, lines } of step.runes) {
    const slot = slotOf(place)
    const where = { kind: 'rune', ...(slot ? { slot } : {}) } as const
    put(out === null ? null : { ...where, name: out }, { ...where, name, lines })
    if (slot) {
      found.places.push(`item:${slot}`)
    }
  }
  const overrides = build.sets.trees[build.sets.activeTreeIndex - 1]?.attributeOverrides
  const attributeToday = (id: number): SwapAttribute | null => attributeOfPoint(overrides, id)
  found.out.push(...bigFirst(step.nodesOut).map((node) => nodePiece(node, attributeToday(node.id))))
  found.in.push(...bigFirst(step.nodesIn).map((node) => nodePiece(node, chosen(node))))
  for (const node of step.nodesChanged) {
    put(nodePiece(node, attributeToday(node.id)), nodePiece(node, chosen(node)))
  }
  const point = pointToShow(step)
  if (point) {
    found.places.push(`tree:${point.id}`)
  }
  return found
}

/** Of each skill with a new support, and of the main one when its own changes or no other does. */
function manaCosts(
  step: PlannedStep,
  { xml, build, manaCosts: others, gainBefore }: StepSides,
  mainSkill: string
): NonNullable<SwapCard['manaCosts']> {
  const gems = gemsIn(build, savedSelection(build).skillSetId)
  const own = moreThan('manaCost', step.gain, gainBefore)
  const costs = [...others].map(([group, by]) => ({
    skill:
      gems.find((one) => one.group === fileGroup(xml, group))?.name ??
      step.supports.find((one) => one.group === group)?.skill ??
      '',
    by
  }))
  const isOnlyInOthers = others.size > 0 && step.supports.every(({ group }) => others.has(group))
  return !isOnlyInOthers || own ? [{ skill: mainSkill, by: own }, ...costs] : costs
}

const chosen = ({ attribute }: Poe2PlanNode): SwapAttribute | null =>
  attribute && ATTRIBUTE_OF[attribute]

const IMPORTANCE = ['keystone', 'notable', 'socket']
const importance = ({ kind }: Poe2PlanNode): number => {
  const at = IMPORTANCE.indexOf(kind)
  return at === -1 ? IMPORTANCE.length : at
}
const bigFirst = (nodes: readonly Poe2PlanNode[]): readonly Poe2PlanNode[] =>
  nodes.toSorted((a, b) => importance(a) - importance(b))

const pointToShow = ({ nodesIn, nodesOut, nodesChanged }: PlannedStep): Poe2PlanNode | undefined =>
  [nodesIn, nodesOut, nodesChanged].flatMap(bigFirst)[0]

/** The card of a step, with the numbers read from the two texts and nothing taken from the search. */
export function stepCard(step: PlannedStep, sides: StepSides): SwapCard {
  const { before, after, next } = sides
  const { places, ...pieces } = piecesOf(step, sides)
  const compared = comparedNumbers(before.reading.stats, after.reading.stats, null)
  const isAll = sides.measured === 'all-minions'
  // Path of Building shows one minion skill; the plan counts them all.
  const allMinions = ({ watched }: StepReading): number => Math.round(watched.now.hits ?? 0)
  const feel = feelOf(step, {
    gainBefore: sides.gainBefore,
    before: before.watched.now,
    after: after.watched.now,
    mainGroup: before.reading.stats.phase.mainSocketGroup,
    stoppers: sides.stoppers
  })
  const inSet = step.nodesIn.filter(({ mainSetOnly }) => mainSetOnly)
  return {
    kind: 'step',
    slot: null,
    skill: null,
    ...pieces,
    ...compared,
    ...(isAll
      ? {
          before: { ...compared.before, damage: allMinions(before) },
          after: { ...compared.after, damage: allMinions(after) },
          damage: { ...compared.damage, of: 'all-minions', from: 'minion' }
        }
      : {}),
    manaCost: moreThan('manaCost', step.gain, sides.gainBefore),
    manaCosts: manaCosts(step, sides, compared.damage.skill),
    worse: worseNumbers(before.watched, after.watched, playedSkill(before.reading.stats)),
    rewardsUncounted: uncountedRewards(next, savedSelection(next)),
    chaosImmune: after.watched.chaosImmune,
    unread: step.pieces.flatMap(({ name, unread }) => (unread.length > 0 ? [name] : [])),
    // The search refuses a piece above the level of the character.
    level: null,
    places: [...new Set(places)].slice(0, MOST_PLACES),
    feel: [...feel].map(([sign, by]) => ({ sign, by })),
    gainIsSmall: feel.size > 0 && givesLittle(before.watched.now, after.watched.now),
    onlyInSet:
      inSet.length > 0
        ? {
            set: sides.weaponSet,
            points: bigFirst(inSet).map((node) => nodePiece(node, chosen(node)))
          }
        : null,
    points:
      step.changes.add.length + step.changes.remove.length > 0
        ? {
            spent: step.changes.add.length,
            back: step.changes.remove.length,
            attributes: 0,
            attribute: null,
            node: pointToShow(step)?.id ?? null
          }
        : null
  }
}
