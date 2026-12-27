import type { Poe2PlanAttribute, Poe2TreeModel } from '../engine/build-plan'
import type { SearchGoal } from '../trade/item-search'
import { FloorSums, NOTHING, type NumberSum } from './floor-sums'

export type NodeSum = NumberSum

const PLAN_ATTRIBUTES: readonly Poe2PlanAttribute[] = ['Strength', 'Dexterity', 'Intelligence']
/** Gold and work to give a point back: each one has to pay for itself. */
export const CHANGE_COST = 0.001

export type TreeSumsOptions = {
  readonly goal: SearchGoal
  /** How far above its floor each number must stay, after PoB2 disagreed with the sums. */
  readonly margins?: Readonly<Record<string, number>>
  /** For trees that give back a single branch, which may be one that no longer changes anything. */
  readonly oneAtATime?: boolean
}

/** What each passive adds, by its place in the model. */
export class TreeSums extends FloorSums {
  readonly links: readonly (readonly number[])[]
  readonly free: readonly boolean[]
  /** What each node adds when in and out, against the plan the model was read around. */
  private readonly inside: readonly NodeSum[]
  private readonly outside: readonly NodeSum[]
  private readonly choices: readonly (readonly NodeSum[] | null)[]

  constructor(
    model: Poe2TreeModel,
    startsIn: readonly boolean[],
    { goal, margins = {}, oneAtATime = false }: TreeSumsOptions
  ) {
    super(
      model,
      model.effects.map(({ delta }) => delta),
      goal,
      margins
    )
    const place = new Map(model.nodes.map(({ id }, index) => [id, index]))
    const effect = (index: number | null): NodeSum => (index === null ? NOTHING : this.sums[index])
    this.links = model.nodes.map(({ links }) => links.flatMap((id) => place.get(id) ?? []))
    // What PoB2 cannot see may still serve the person who chose it, so it stays. A node the plan took
    // was chosen by its numbers, and may go back once they are gone. Two of those may only be useless
    // because of each other, which the sums cannot tell: they go one at a time.
    this.free = model.nodes.map(
      ({ free, taken, effect: index }) =>
        free && !(index !== null && model.effects[index].hidden && (taken || !oneAtATime))
    )
    this.inside = model.nodes.map((node, at) => (startsIn[at] ? NOTHING : effect(node.effect)))
    this.outside = model.nodes.map((node, at) => (startsIn[at] ? effect(node.effect) : NOTHING))
    this.choices = model.nodes.map(
      ({ options }) => options && PLAN_ATTRIBUTES.map((name) => this.sums[options[name]])
    )
  }

  /** `choice` is the attribute an attribute node gives, -1 for every other node. */
  of(node: number, isIn: boolean, choice: number): NodeSum {
    const options = this.choices[node]
    if (options) {
      return isIn && choice >= 0 ? options[choice] : NOTHING
    }
    return isIn ? this.inside[node] : this.outside[node]
  }

  hasChoice(node: number): boolean {
    return this.choices[node] !== null
  }
}

export const attributeAt = (choice: number): Poe2PlanAttribute => PLAN_ATTRIBUTES[choice]
export const choiceOf = (attribute: Poe2PlanAttribute | null): number =>
  attribute === null ? -1 : PLAN_ATTRIBUTES.indexOf(attribute)
