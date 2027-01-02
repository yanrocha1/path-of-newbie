import type { Poe2Build } from '../../../shared/poe2/build'
import { saidLevel, treeIn } from '../../../shared/poe2/build/build-view'
import type { RewardsLeft } from '../../../shared/poe2/build/campaign-rewards'
import { phasesOf } from '../../../shared/poe2/build/phases'
import type {
  Poe2BuildAsks,
  Poe2CalculatedStats,
  Poe2CheckUp,
  Poe2GemUpgrades,
  Poe2ItemModValues,
  Poe2PhaseReading,
  Poe2PieceWishes
} from '../../../shared/poe2/engine'
import { shownNumbers } from '../../../shared/poe2/engine/shown-numbers'
import { leftAt } from '../../../shared/poe2/leveling/person-rewards'
import { isJewelSlot, type OwnSlot } from '../../../shared/poe2/live/own-pieces'
import { placesUnknown } from '../../../shared/poe2/live/unknown-places'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { SavedBuild } from '../build/build-files'
import { plannerGameDataReader, type PlannerGameData } from '../build/planner-game-data'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { readBuildAsks } from '../engine/build-asks'
import { findPieceWishes, type ShortOf } from '../engine/build-piece-wishes'
import { buildCheckUp } from '../engine/pob-engine-check-up'
import { GAVE_WAY, patiently } from '../engine/pob-engine-loan'
import { itemModValues, type EngineReading, type SendToEngine } from '../engine/pob-engine-readings'
import type { PobEngineService } from '../engine/pob-engine-service'
import { normalizeEngineSnapshot } from '../engine/pob-engine-stats-normalize'
import { defaultPhaseFromBuild, phaseSelectionKey } from '../engine/pob-engine-summary-sync'
import { wornAndDisplaced } from '../live/displaced-weapons'
import { dressedAs } from '../live/dress-engine'
import { isGemToCome } from '../live/own-gems-xml'
import { withoutSkillsToCome } from './skills-to-come'
import type { OwnForCopied } from '../live/own-copied'
import type { PointToTake } from '../live/point-to-take'
import { levelOfPieces, levelOfSteps, levelOfTree, spentIn } from './ready-for'

export type OtherHands = {
  /** The main skill deals no damage with them. */
  readonly isIdle: boolean
  readonly wishes: ReadonlyMap<string, Poe2PieceWishes>
  /** Only of the pieces worth changing. */
  readonly values: ReadonlyMap<string, Poe2ItemModValues>
}

/** Whom the answer is for: the person as they are now, or the build alone while the app knows
 *  nothing of them. */
export type ImproveSubject = {
  /** Changes with the pieces they wear and the bonuses of the campaign they took. */
  readonly key: string
  /** Which of their characters it is of; null when the game does not tell, or of the build alone. */
  readonly who: string | null
  readonly of: 'person' | 'build'
  readonly lent: boolean
  readonly level: number
  /** Null when `level` is only what a file without one opens with. */
  readonly saidLevel: number | null
  /** What the pieces of the build are for, at the stage they are in. */
  readonly piecesFrom: () => Promise<number>
  /** What the small steps are for; null while they are in an earlier stage. */
  readonly stepsFrom: () => Promise<number | null>
  readonly build: Poe2Build
  /** What the bonuses of the campaign nobody knows of may give them; null for the build alone. */
  readonly rewardsLeft: RewardsLeft | null
  readonly point: PointToTake | null
  /** Points the tree of the file surely still has, for the plan to spend. */
  readonly spare: () => Promise<number>
  /** The points they have in the tree; null when it is the one of the build. None while the app does
   *  not know them and the whole tree of the file does not fit their level. */
  readonly held: () => Promise<readonly number[] | null>
  /** The worn places, by the engine's names. */
  readonly places: readonly string[]
  /** What they have in the hands of the other set of weapons, and in the sockets of the tree. */
  readonly apart: readonly string[]
  /** Those the person said to be empty. */
  readonly bare: readonly OwnSlot[]
  /** Those of the body the app knows nothing of: while there is one, no resistance, attribute or
   *  Spirit read here is theirs. */
  readonly unknown: readonly OwnSlot[]
  /** Copying a piece now tells the app of this person. */
  readonly canCopy: boolean
  /** Whether the piece there is the person's own, and not one of the build in its place. */
  readonly wears: (slot: string) => boolean
  readonly checkUp: (signal: AbortSignal) => Promise<Poe2PhaseReading<Poe2CheckUp>>
  /** What each gem and piece of theirs asks for. */
  readonly asks: (signal: AbortSignal) => Promise<Poe2PhaseReading<Poe2BuildAsks>>
  readonly stats: (signal: AbortSignal) => Promise<Poe2PhaseReading<Poe2CalculatedStats>>
  readonly wishes: (
    slot: string,
    shortOf: ShortOf | null,
    signal: AbortSignal
  ) => Promise<Poe2PhaseReading<Poe2PieceWishes>>
  /** With the other set of weapons in the hands: all of it at once, for putting it there takes long. */
  readonly otherHands: (
    knowsDamage: boolean,
    signal: AbortSignal
  ) => Promise<Poe2PhaseReading<OtherHands>>
  readonly values: (
    slot: string,
    signal: AbortSignal
  ) => Promise<Poe2PhaseReading<Poe2ItemModValues>>
}

/** All the answer needs from the engine and from who plays; the tests give a pretend one. */
export type ImproveEngine = {
  readonly who: (saved: SavedBuild) => Promise<ImproveSubject>
  /** Of the build in the file, for its plan. */
  readonly gems: () => Promise<Poe2PhaseReading<Poe2GemUpgrades>>
}

export type PersonToImprove = {
  /** Which of their characters; null when the game does not tell. */
  readonly character: string | null
  readonly own: OwnForCopied
  /** Places they said to be empty. */
  readonly bare: readonly OwnSlot[]
  readonly point: PointToTake | null
}

const PLACES = ['Helmet', 'Body Armour', 'Gloves', 'Boots', 'Belt', 'Amulet', 'Ring 1', 'Ring 2']

const statsNow: EngineReading<Poe2CalculatedStats> = async (send) =>
  normalizeEngineSnapshot(await send({ op: 'recalc' })).stats

/** What was answered before giving way is not asked again. */
const askedOnce =
  (send: SendToEngine, known: Map<string, unknown>): SendToEngine =>
  async (body) => {
    const key = JSON.stringify(body)
    if (!known.has(key)) {
      known.set(key, await send(body))
    }
    return known.get(key)
  }

async function inOtherHands(
  send: SendToEngine,
  asked: {
    readonly slots: readonly string[]
    readonly level: number
    readonly knowsDamage: boolean
  }
): Promise<OtherHands | null> {
  const { slots, level, knowsDamage } = asked
  const stats = await statsNow(send)
  const wishes = new Map<string, Poe2PieceWishes>()
  const values = new Map<string, Poe2ItemModValues>()
  const isIdle = knowsDamage && stats !== null && (shownNumbers(stats).damage ?? 0) === 0
  for (const slot of isIdle ? [] : slots) {
    const found = await findPieceWishes(send, { slot, level })
    if (found) {
      wishes.set(slot, found)
    }
    const measured = found?.status === 'wishes' ? await itemModValues(slot)(send) : null
    if (measured) {
      values.set(slot, measured)
    }
  }
  return { isIdle, wishes, values }
}

/** A file with stages may have a smaller tree than its level, and one of the game's planner says no
 *  level: only a plain one tells for sure. The campaign gives more points, so this is the least. */
export function sparePoints(build: Poe2Build, tree: Poe2CompactTree | null): number {
  const level = saidLevel(build)
  const spent = spentIn(build, tree)
  return level === null || spent === null || phasesOf(build).length > 0
    ? 0
    : Math.max(0, level - 1 - spent)
}

export function improveEngine(
  service: Pick<PobEngineService, 'readAs' | 'borrowShown' | 'plans' | 'getTreeData'>,
  /** Null while the build on the screens is not the one being played. */
  person: () => Promise<PersonToImprove | null>,
  game: () => Promise<PlannerGameData> = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
): ImproveEngine {
  return {
    gems: () => service.plans.gemUpgrades(),
    who: async ({ build }) => {
      const found = await person()
      const has = found && (found.own.pieces.length > 0 || found.own.points) ? found : null
      const spec = treeIn(build, build.sets.activeTreeIndex)
      const tree = async (): Promise<Poe2CompactTree | null> =>
        spec && (await service.getTreeData(spec.treeVersion))
      const own: OwnForCopied = has?.own ?? {
        stage: defaultPhaseFromBuild(build),
        level: null,
        points: null,
        pieces: []
      }
      let dressed = dressedAs(own)
      const read = async <T>(
        reading: EngineReading<T>,
        signal: AbortSignal
      ): Promise<Poe2PhaseReading<T>> => {
        const answer = await service.readAs(dressed, reading, signal)
        if (answer.status === 'calculated' || answer.reason !== 'engine-error' || !own.points) {
          return answer
        }
        // What fails only with the person's own tree may still be measured with the one of the build.
        const without = dressedAs({ ...own, points: null, lent: true })
        const again = await service.readAs(without, reading, signal)
        dressed = again.status === 'calculated' ? without : dressed
        return again
      }
      // Its socket is a point of their own tree: in the one of the build, the jewel is not there.
      const ofJewel = async <T>(
        reading: EngineReading<T>,
        signal: AbortSignal
      ): Promise<Poe2PhaseReading<T>> =>
        own.points
          ? service.readAs(dressedAs(own), reading, signal)
          : { status: 'not-calculated', reason: 'engine-error' }
      const measure = <T>(
        slot: string,
        reading: EngineReading<T>,
        signal: AbortSignal
      ): Promise<Poe2PhaseReading<T>> => (isJewelSlot(slot) ? ofJewel : read)(reading, signal)
      const inHand = own.stage.weaponSet === 2 ? 2 : 1
      const handsOf = (set: 1 | 2): readonly string[] =>
        set === 2 ? ['Weapon 1 Swap', 'Weapon 2 Swap'] : ['Weapon 1', 'Weapon 2']
      const hands = handsOf(inHand)
      const otherHands = handsOf(inHand === 2 ? 1 : 2)
      const others = dressedAs({
        ...own,
        stage: { ...own.stage, weaponSet: inHand === 2 ? 1 : 2 }
      })
      const level = own.level ?? build.character.level
      const bare = found?.bare ?? []
      // A flask or a charm less changes none of the numbers.
      const naked = bare.filter((slot) => !/^(Flask|Charm)/.test(slot)).toSorted()
      const { worn } = wornAndDisplaced({
        now: Object.fromEntries(own.pieces.map(({ slot, text }) => [slot, text])),
        before: []
      })
      const texts = own.pieces.map(({ slot, text }) => [slot, text])
      return {
        key: JSON.stringify([
          ...texts,
          ...(naked.length > 0 ? [{ bare: naked }] : []),
          ...(has && own.rewards ? [{ rewards: own.rewards }] : [])
        ]),
        who: found?.character ?? null,
        of: has ? 'person' : 'build',
        lent: has?.own.lent === true,
        level,
        saidLevel: own.level ?? saidLevel(build),
        piecesFrom: async () => levelOfPieces(build, own.stage, await tree()),
        stepsFrom: async () => levelOfSteps(build, own.stage, await tree()),
        build,
        rewardsLeft: has && own.rewards ? leftAt(own.rewards, level) : null,
        point: has?.point ?? null,
        spare: async () => (has?.point || !spec ? 0 : sparePoints(build, await tree())),
        held: async () =>
          !has
            ? null
            : (own.points?.taken ?? (level < levelOfTree(build, await tree()) ? [] : null)),
        places: [...hands, ...PLACES],
        apart: own.pieces
          .map(({ slot }) => slot)
          .filter((slot) => otherHands.includes(slot) || isJewelSlot(slot)),
        bare,
        // A whole build answers for itself, and a guide of the planner has no plain pieces.
        unknown: has || build.source.kind === 'planner' ? placesUnknown(worn, bare, inHand) : [],
        canCopy: found !== null,
        wears: (slot) => own.pieces.some((piece) => piece.slot === slot),
        checkUp: async (signal) => {
          const answer = await read(buildCheckUp, signal)
          if (answer.status !== 'calculated' || own.level === null) {
            return answer
          }
          const known = await game()
          const today = await withoutSkillsToCome(
            answer.values,
            own.level,
            (gem) => isGemToCome(gem, own.level!, known),
            async () => {
              const asks = await read(readBuildAsks, signal)
              return asks.status === 'calculated' ? asks.values : null
            }
          )
          return { ...answer, values: today }
        },
        asks: (signal) => read(readBuildAsks, signal),
        stats: (signal) => read(statsNow, signal),
        wishes: (slot, shortOf, signal) =>
          measure(slot, (send) => findPieceWishes(send, { slot, level }, shortOf), signal),
        otherHands: async (knowsDamage, signal) => {
          const slots = own.pieces
            .map(({ slot }) => slot)
            .filter((slot) => otherHands.includes(slot))
          const known = new Map<string, unknown>()
          const found = await service.borrowShown<OtherHands | null>(
            async (engine, xml, isAwaited) => {
              if (signal.aborted) {
                return null
              }
              await others.open(engine, xml)
              if (!isAwaited()) {
                await others.dress(engine, isAwaited)
              }
              return isAwaited()
                ? GAVE_WAY
                : patiently((given) =>
                    given.read((send) =>
                      inOtherHands(askedOnce(send, known), { slots, level, knowsDamage })
                    )
                  )(engine, xml, isAwaited)
            }
          )
          return !found
            ? { status: 'not-calculated', reason: signal.aborted ? 'cancelled' : 'engine-error' }
            : 'reason' in found
              ? { status: 'not-calculated', reason: found.reason }
              : { status: 'calculated', phaseKey: phaseSelectionKey(others.phase), values: found }
        },
        values: (slot, signal) => measure(slot, itemModValues(slot), signal)
      }
    }
  }
}
