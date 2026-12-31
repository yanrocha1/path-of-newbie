import type { Poe2Build } from '../../../shared/poe2/build'
import { savedSelection } from '../../../shared/poe2/build/build-view'
import { rewardsLeft, uncountedRewards } from '../../../shared/poe2/build/campaign-rewards'
import {
  engineSelection,
  phaseAtLevel,
  phasesOf,
  type BuildPhase
} from '../../../shared/poe2/build/phases'
import { headOfItem } from '../../../shared/poe2/copied-item'
import type { Poe2BuildAsks } from '../../../shared/poe2/engine'
import { leftAt } from '../../../shared/poe2/leveling/person-rewards'
import {
  lackIn,
  NOTHING_AHEAD,
  onBody,
  OWN_SLOTS,
  pointsToCome,
  spiritShortOf,
  type AheadLack,
  type AheadOf,
  type AheadWhere,
  type Having,
  type LiveAhead,
  type WhereToGet
} from '../../../shared/poe2/live'
import { readBuildAsks } from '../engine/build-asks'
import { findPieceWishes } from '../engine/build-piece-wishes'
import { isRefusal } from '../engine/pob-engine-guard'
import type { PobEngineService } from '../engine/pob-engine-service'
import { dressedAs } from './dress-engine'
import type { OwnForCopied } from './own-copied'

type Reads = Pick<PobEngineService, 'readAs' | 'readAside'>
/** Beyond these the person has time to find it by themself. */
const MOST_STAGES_AHEAD = 3
const MOST_ROWS = 3

export type Ahead = {
  /** The build they play, and what names it: another text of it has another name. */
  readonly build: Poe2Build
  readonly name: string
  readonly own: OwnForCopied
}

const slotsOf = ({ build, own }: Ahead): Poe2Build['sets']['items'][number]['slots'] =>
  build.sets.items.find(({ id }) => id === own.itemSetId)?.slots ?? {}

/** Null when no piece at all is known: a planner's file brings none, and the person told of none. */
function madeOf(asked: Ahead): AheadOf | null {
  const { own } = asked
  const isInBuild = Object.values(slotsOf(asked)).some(Boolean)
  if (onBody(own.pieces).length === 0) {
    return isInBuild ? 'build' : null
  }
  return !isInBuild ? 'some' : own.lent ? 'lent' : 'mine'
}

/** What the next gem or stage of the build will ask of the person as they are now, the same one a
 *  copied item is compared with. */
export function lookAhead(service: Reads) {
  /** What a stage asks does not change with the person. */
  const stages = new Map<string, Poe2BuildAsks>()

  async function stageAsks({ build, name, own }: Ahead, phase: BuildPhase | null) {
    const key = `${name}/${phase?.key ?? ''}`
    const known = stages.get(key)
    if (known) {
      return known
    }
    const stage = phase ? engineSelection(build, phase.selection) : own.stage
    const { rewards: _, ...others } = own
    const plain: OwnForCopied = { ...others, stage, level: null, points: null, pieces: [] }
    const read = await service.readAside(dressedAs(plain), readBuildAsks)
    if (read.status !== 'calculated') {
      return null
    }
    // One build at a time: what was read of the others only takes room.
    if (![...stages.keys()].every((one) => one.startsWith(`${name}/`))) {
      stages.clear()
    }
    stages.set(key, read.values)
    return read.values
  }

  /** The person in the engine; with the tree of the build when theirs cannot be read. */
  async function personAsks(own: OwnForCopied) {
    const read = await service.readAs(dressedAs(own), readBuildAsks)
    if (read.status === 'calculated') {
      return { asks: read.values, own }
    }
    if (!own.points || read.reason !== 'engine-error') {
      return null
    }
    const lent = { ...own, points: null, lent: true }
    const again = await service.readAs(dressedAs(lent), readBuildAsks)
    return again.status === 'calculated' ? { asks: again.values, own: lent } : null
  }

  /** Null when it could not be measured now. */
  async function ahead(asked: Ahead): Promise<LiveAhead | null> {
    if (!madeOf(asked)) {
      return NOTHING_AHEAD
    }
    const person = await personAsks(asked.own)
    if (!person) {
      return null
    }
    const { build, name } = asked
    const { asks, own } = person
    const { level } = own
    const of = madeOf({ build, name, own })!
    const { spirit } = asks.has
    // What the app does not know they took may still be theirs.
    const leftBy = (when: number | null) => own.rewards && { left: leftAt(own.rewards, when) }
    const leftNow = leftBy(level)
    const mayStillCome = leftNow ? rewardsLeft(leftNow, 'spirit') : asks.spiritToCome
    const short = spiritShortOf(asks, spirit, level, mayStillCome)
    const spiritShort = short && { ...short, of }
    const next =
      level === null
        ? null
        : await nextOf(asked, { level, has: asks.has, now: asks, plain: asks.plain })
    if (next === undefined) {
      return null
    }
    const lacks = next ? next.need - next.has : 0
    const leftThen = next ? leftBy(next.level) : undefined
    const maybe = !next
      ? 0
      : next.what === 'spirit' && !leftThen
        ? mayStillCome
        : rewardsLeft(leftThen ?? uncountedRewards(build, next.selection), next.what)
    const lack = next && {
      ...next,
      points: pointsToCome(next.asks, next.what, own.points?.taken ?? null),
      unsure: lacks <= maybe,
      ...(lacks > maybe && maybe > 0 && { maybe }),
      of
    }
    // The Spirit of the campaign may be there already: nothing is said to be missing.
    const isGuess = lack?.what === 'spirit' && lack.unsure
    return { next: lack && !isGuess ? bare(lack) : null, spirit: spiritShort }
  }

  /** `undefined` when a stage could not be read: then nothing is said of what comes. */
  async function nextOf(asked: Ahead, having: Having) {
    const { build } = asked
    const phases = phasesOf(build).filter(({ level }) => level !== null)
    const now = phaseAtLevel(phases, having.level)
    const at = now ? phases.indexOf(now) : -1
    const later = phases.slice(at + 1, at + 1 + MOST_STAGES_AHEAD)
    const selection = now?.selection ?? savedSelection(build)
    const own = { key: now?.key ?? '', level: having.level, until: later[0]?.level ?? null }
    const whole = await stageAsks(asked, now)
    if (!whole) {
      return undefined
    }
    // The gems of the person are at the level of today: the ones to come are in the stage as it ends.
    const asks: Poe2BuildAsks = {
      ...having.now,
      gems: whole.gems,
      supports: whole.supports,
      spiritOf: [
        ...whole.spiritOf.filter(({ isGem }) => isGem),
        ...having.now.spiritOf.filter(({ isGem }) => !isGem)
      ]
    }
    const first = lackIn({ ...own, asks }, having)
    if (first) {
      return { ...first, stage: null, asks: whole, selection }
    }
    for (const [index, phase] of later.entries()) {
      const asks = await stageAsks(asked, phase)
      if (!asks) {
        return undefined
      }
      const until = later[index + 1]?.level ?? null
      const lack = lackIn({ key: phase.key, level: phase.level!, until, asks }, having)
      if (lack) {
        return { ...lack, stage: phase.key, asks, selection: phase.selection }
      }
    }
    return null
  }

  /** The mods that give it in the pieces of the person, each piece in its own turn so that a copied
   *  item never waits for all of them. */
  async function where(asked: Ahead, lack: AheadLack, signal: AbortSignal): Promise<AheadWhere> {
    const { own } = asked
    const inBuild = slotsOf(asked)
    const mine = new Map(own.pieces.map(({ slot, text }) => [slot, headOfItem(text)]))
    // What a piece asks for has to be there before it is worn, so never in the piece itself.
    const asker = lack.by && 'slot' in lack.by ? lack.by.slot : null
    const slots = OWN_SLOTS.filter(
      (slot) => !slot.endsWith('Swap') && slot !== asker && (mine.has(slot) || inBuild[slot])
    )
    const shortOf = { what: lack.what, short: lack.need - lack.has - (lack.maybe ?? 0) }
    const rows: WhereToGet[] = []
    let isMissed = false
    for (const slot of slots) {
      const read = await service.readAs(
        dressedAs(own),
        (send) =>
          findPieceWishes(send, { slot, level: own.level ?? lack.level }, shortOf).catch(
            (error: unknown) => {
              if (!isRefusal(error)) {
                throw error
              }
              // Said here and not to the person: to try again would never change it.
              console.error('[poe2] the engine does not measure this piece', slot, error)
              return { status: 'not-measured' as const, wishes: [] }
            }
          ),
        signal
      )
      if (read.status !== 'calculated') {
        isMissed = true
        // One the engine cannot read says nothing of the others.
        if (read.reason !== 'engine-error') {
          break
        }
        continue
      }
      for (const { gain, lines, instead } of read.values.wishes) {
        if (gain.is === 'mend' && gain.what === lack.what) {
          rows.push({
            slot,
            own: mine.get(slot) ?? null,
            lines,
            instead,
            gives: Math.round(gain.missing - gain.left),
            left: Math.ceil(gain.left)
          })
        }
      }
    }
    return {
      of: lack,
      // A free place before one that takes another mod away.
      rows: rows
        .toSorted(
          (a, b) => a.left - b.left || Number(a.instead !== null) - Number(b.instead !== null)
        )
        .slice(0, MOST_ROWS),
      ...(isMissed && { missed: true })
    }
  }
  return { ahead, where }
}

function bare({
  what,
  level,
  stage,
  need,
  has,
  by,
  points,
  unsure,
  maybe,
  of
}: AheadLack): AheadLack {
  return { what, level, stage, need, has, by, points, unsure, ...(maybe && { maybe }), of }
}
