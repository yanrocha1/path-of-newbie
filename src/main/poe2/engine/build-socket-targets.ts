import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2MeasuredPlan,
  type Poe2PieceTarget,
  type Poe2PieceTargetOptions,
  type Poe2SocketTarget
} from '../../../shared/poe2/engine'
import { losesNothing, takePath } from '../../../shared/poe2/upgrades'
import { closeMargins, raiseMargins } from './build-optimizer-margins'
import type { ClosedSocket, PieceAffixes, SlotAffixes } from './pob-engine-pieces'
import { measurePlans, numbersWith, treeModel, type SendToEngine } from './pob-engine-readings'

const SOCKETS_PAID = 3
const WORTH_CHANGING = 0.01
const MOST_TRIES = 3

type FloorMargins = Readonly<Record<string, number>>

type Judge = {
  readonly worth: (plan: Poe2MeasuredPlan) => number
  readonly exampleFor: (
    slot: SlotAffixes,
    path: readonly number[]
  ) => Promise<Poe2PieceTarget | null>
}

/** Jewel sockets the tree does not have yet: the way there and the jewel, paid with the points worth
 *  least when there are none to spend. */
export async function findSocketTargets(
  send: SendToEngine,
  model: PieceAffixes,
  { goal, sparePoints = 0 }: Poe2PieceTargetOptions,
  { worth, exampleFor }: Judge
): Promise<readonly Poe2SocketTarget[]> {
  const [closest] = model.closed
  const plain = model.slots.find((slot) => slot.plain)
  if (!closest || !plain) {
    return []
  }
  const empty = { slot: closest.slot, out: null, outUnread: [], lostSkills: [], before: model.worn }
  const example = await exampleFor({ ...plain, ...empty }, closest.path)
  if (!example) {
    return []
  }
  const { base, mods } = example
  const raw = [plain.raw, ...mods].join('\n')
  const today = await treeModel(UNCHANGED_PLAN)(send)
  if (!today) {
    return []
  }
  // The jewel is worth the same in any of them, and what it gives is what the points may take.
  const way = { ...UNCHANGED_PLAN, add: closest.path }
  const without = await numbersWith(way)(send)
  const having = await numbersWith({ ...way, items: [{ slot: closest.slot, raw }] })(send)
  const before = Object.fromEntries(
    Object.entries(today.before).map(([name, value]) => [
      name,
      value + (having[name] ?? 0) - (without[name] ?? 0)
    ])
  )
  const tree = { ...today, before }
  const paidWith = (
    { slot, path }: ClosedSocket,
    margins: FloorMargins
  ): readonly Poe2BuildPlan[] => {
    const fitted = takePath(tree, UNCHANGED_PLAN, path, { goal, sparePoints, margins })
    return fitted ? [{ ...UNCHANGED_PLAN, items: [{ slot, raw }], ...fitted }] : []
  }
  const measure = async (plans: readonly Poe2BuildPlan[]): Promise<readonly Poe2MeasuredPlan[]> =>
    ((await measurePlans(send, plans))?.plans ?? []).flatMap((one) => (one ? [one] : []))

  const names = new Map(tree.nodes.map(({ id, name }) => [id, name]))
  const margins = closeMargins(tree)
  const first = await measure(model.closed.flatMap((socket) => paidWith(socket, margins)))
  const best: Poe2MeasuredPlan[] = []
  for (const start of first.toSorted((a, b) => worth(b) - worth(a)).slice(0, SOCKETS_PAID)) {
    const socket = model.closed.find(({ slot }) => slot === start.plan.items[0].slot)!
    let now = start
    let raised = margins
    for (let tries = 0; tries < MOST_TRIES && !losesNothing(now); tries += 1) {
      raised = raiseMargins(raised, [now])
      const [next] = await measure(paidWith(socket, raised))
      if (!next) {
        break
      }
      now = next
    }
    best.push(losesNothing(now) ? now : start)
  }
  return best
    .filter((one) => worth(one) > WORTH_CHANGING)
    .toSorted((a, b) => Number(losesNothing(b)) - Number(losesNothing(a)) || worth(b) - worth(a))
    .map(({ plan, gain, worse, lacks }) => {
      const chosen = new Map(plan.attributes.map(({ id, attribute }) => [id, attribute]))
      const named = (ids: readonly number[]): string[] =>
        ids.map((id) => chosen.get(id) ?? names.get(id) ?? '')
      return {
        slot: plan.items[0].slot,
        base,
        mods,
        nodesIn: named(plan.add),
        nodesOut: named(plan.remove),
        gain,
        worse,
        lacks
      }
    })
}
