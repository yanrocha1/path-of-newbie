import { calculatedNumbersSummary, UNKNOWN_NAME } from '../build/summary-numbers'
import { attributesAt, type Poe2Build, type PointAttribute } from '../build'
import { officialGem } from '../build/game-names'
import { phaseAtLevel, phasesOf, type BuildPhase } from '../build/phases'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import { assumedSaid } from './assumed-told'
import { FIRST_AT_THE_END } from './campaign-end'
import { ascendancySaid } from './ascendancy-order'
import { baseClassOf } from './game-class-names'
import { mostPointsAt } from './level-points'
import { emptySockets, itemSaid, jewelsLeftOut } from './items-told'
import type { LiveState, OwnNumbers } from './live-state'
import type { WornPiece } from './own-pieces'
import type { PlayedBuild } from './played-build'
import { mapsSaid } from './maps-told'
import { othersSaid } from './others-told'
import { missingOf, takenAsSaid } from './said-points'
import { setPath } from './set-path'
import { setsNowSaid } from './sets-now-told'
import { inSetsSaid, nextPointSaid, noNextSaid } from './sets-told'
import { goalOf, pointsHeld } from './way-ahead'

const MAX_POINTS = 60
const MAX_MISSING = 16
const MAX_SMALL = 12

/** What the person has now, what they are walking to, and what the app had to suppose. Each part is
 *  told again only when it changes. */
export const NOW = ['character', 'points', 'items', 'numbers'] as const
export const PARTS = [...NOW, 'target', 'assumed', 'others', 'maps'] as const
export type Part = (typeof PARTS)[number]
/** Every part as the text the AI reads. */
export type LiveTold = Readonly<Record<Part, string>>

export type LiveFacts = {
  readonly state: LiveState
  readonly tree: Poe2CompactTree | null
  /** Null without a build to walk to, or when the person chose to see none. */
  readonly build: Poe2Build | null
  /** How that build is known to be of this character, or why there is none. */
  readonly whichBuild: PlayedBuild['is'] | 'not-on-screen'
  /** Of the character being played only. */
  readonly pieces: readonly WornPiece[]
  /** False while it is not known which character that is: then there are no pieces to tell of. */
  readonly isWhoKnown: boolean
  /** Null while they are still being measured. */
  readonly numbers: OwnNumbers | null
}

export type Said = Record<string, unknown>

/** A stage by its level: its title in the file is free text. */
export function stageSaid(phases: readonly BuildPhase[], phase: BuildPhase | null): string {
  if (!phase) {
    return 'the one the build was saved with'
  }
  return phase.level !== null
    ? `from level ${phase.level}`
    : phase.final
      ? 'the last one'
      : `number ${phases.indexOf(phase) + 1} of ${phases.length}`
}

const pointSaid = ({ id, name }: Poe2TreeNode): Said => ({ id, name })

/** The ascendancy's come from its trials, and not from levels. */
const missingSaid = (node: Poe2TreeNode): Said => ({
  ...pointSaid(node),
  ...(node.ascendancy ? { ofAscendancy: true } : {})
})

const ATTRIBUTES: Readonly<Record<PointAttribute, string>> = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence'
}

/** Where a point lets one choose, what the build chose, as the screen names it. */
function asChosen(node: Poe2TreeNode, choices: ReadonlyMap<number, PointAttribute>): Poe2TreeNode {
  const chosen = choices.get(node.id)
  const name = chosen && ATTRIBUTES[chosen]
  return name
    ? { ...node, name, stats: node.stats.map((line) => line.replace('any Attribute', name)) }
    : node
}

function characterSaid({ character, className, question, isSupposed }: LiveState): Said {
  const base = className && baseClassOf(className)
  return {
    class: base ?? 'not known',
    ...(className && className !== base ? { ascendancy: className } : {}),
    level: character?.level ?? 'not known',
    ...(question
      ? {
          doubt: question.isSwitch
            ? 'the app is still asking the player whether they changed to another character'
            : 'the app is still asking the player which character this is'
        }
      : isSupposed
        ? {
            doubt:
              'supposed by the app: the last one played, or the one that goes with the build just brought. Go on with it, and ask only when something does not fit'
          }
        : {})
  }
}

function howKnown({ character, missing, question }: LiveState): string {
  if (character?.source === 'by-hand') {
    return 'those the player marked by hand in the app'
  }
  if (missing) {
    return missing === 'beginning'
      ? 'partly: the first points were not told by the game and are supposed from the target'
      : 'mostly: a piece of what the game told is missing, so some point may be wrong or not listed'
  }
  if (question) {
    return question.isSwitch
      ? 'those from before the game was last opened: a later one may be of another character'
      : 'mostly: the last ones may be of another character of theirs'
  }
  return 'all, told by the game'
}

function pointsSaid({ state, tree, build, pieces }: LiveFacts): Said {
  const { character, className, missing, question } = state
  if (!character?.taken || !tree) {
    return {
      known:
        'not known: which points this character has could not be read. They may well have some: never say that they have none, ask'
    }
  }
  const { spent, inAscendancy } = pointsHeld(tree, { taken: character.taken, className })
  const own = [...spent].sort((a, b) => a - b).map((id) => tree.nodes[String(id)]!)
  const small = own.filter(({ kind, ascendancy }) => kind === 'small' && !ascendancy)
  const named = (isWanted: (node: Poe2TreeNode) => boolean): readonly Said[] =>
    own.filter(isWanted).slice(0, MAX_POINTS).map(pointSaid)
  const { level } = character
  const sets = build && setPath(build, tree, { ...character, taken: character.taken })
  const inTree = sets?.counts.points ?? spent.size - inAscendancy
  const inSets = sets && inSetsSaid(sets, build, tree, character)
  const isMadeUp = inSets?.isMadeUp === true
  // Before the end of the campaign its rewards are still to come.
  const unspent =
    !isMadeUp &&
    level !== null &&
    level >= FIRST_AT_THE_END &&
    !missing &&
    !question &&
    !character.said
      ? mostPointsAt(level) - inTree
      : 0
  return {
    known: howKnown(state),
    // Of supposed points the number may not even fit the level.
    ...(missing === 'beginning' || isMadeUp ? {} : { spent: inTree }),
    ...(missing === 'beginning' ? {} : { spentInAscendancy: inAscendancy }),
    ...(unspent > 0 ? { mayHaveToSpend: `up to ${unspent}: the game does not tell how many` } : {}),
    ...(character.said === undefined
      ? {}
      : {
          correctedByThePlayer: `they say they have spent ${character.said} outside the ascendancy; which ones are not listed here is not known`
        }),
    ...(character.marked
      ? {
          markedByThePlayer:
            'they marked some points as taken or not by hand, in the app, and the game did not confirm those yet'
        }
      : {}),
    ...(inSets && { weaponSets: inSets.weaponSets }),
    keystones: named(({ kind }) => kind === 'keystone'),
    notables: named(({ kind, ascendancy }) => kind === 'notable' && !ascendancy),
    ...emptySockets(own, pieces),
    ascendancyPoints: named(({ ascendancy }) => Boolean(ascendancy)),
    // Of a new character they are all there is.
    ...(small.length > 0 && small.length <= MAX_SMALL ? { smallPoints: small.map(pointSaid) } : {})
  }
}

function numbersSaid({ numbers, build }: LiveFacts): Said {
  if (numbers?.status === 'calculated') {
    return {
      ...calculatedNumbersSummary(numbers.stats),
      madeOf:
        'their level, points, own items and own jewels only, with the skills of the target their level allows and its attribute choices; a place with no item of theirs counts as empty, so the real numbers may be higher',
      notKnown: `what is null${numbers.progress === 'unknown' ? ': how far they are in the campaign is not known, and it changes the resistances. Ask what the game shows them' : ''}`,
      campaignRewards: numbers.bonusesAssumed
        ? 'the fixed ones of the acts behind them are counted as taken, which nobody confirmed, and those with a choice are not: the real elemental resistances and Spirit may differ a little. They can make them equal to the game with the button "Igualar ao jogo" ("Match the game") beside their numbers'
        : numbers.rewardsUnknown
          ? 'only those the app knows they took; it does not know of all, so the real elemental resistances and Spirit may be higher: ask them to check in the game'
          : 'those they took, all known',
      ...jewelsLeftOut(numbers.jewels),
      ...(numbers.withoutAscendancy ? { leavesOut: 'their ascendancy points' } : {})
    }
  }
  const why = !build
    ? 'there is no target build to lend the skills'
    : numbers?.reason === 'not-known'
      ? 'their level or their points are not known yet'
      : numbers?.reason === 'no-pieces'
        ? 'none of their items is known: they can copy each one in the game with Ctrl+C'
        : numbers
          ? 'it could not be done now'
          : 'it is still being done'
  return { notCalculated: why }
}

const NO_TARGET: Partial<Record<LiveFacts['whichBuild'], string>> = {
  'no-build': 'not known: the app has no build for this character. Offer to import one',
  'which-build':
    'not known: the app has more than one that may be of this character, and is asking the player which',
  'which-character': 'not known: the app is asking the player which character this is'
}

const MOST_CHANGED = 12
/** What the player sees as changed and has not marked as done. Only the game's own names of gems: the
 *  file may have written anything in their place. */
function changedSaid({ levelNews }: LiveState, phases: readonly BuildPhase[]): Said {
  if (!levelNews) {
    return {}
  }
  const { after, point, stage, skills } = levelNews
  const nameOf = (name: string): string => officialGem(name) ?? UNKNOWN_NAME
  const began = phases.find(({ key }) => key === stage)
  return {
    changedSinceTheyLastDidIt: {
      afterLevel: after,
      ...(point ? { passivePointToSpend: true } : {}),
      ...(began ? { stageThatBegan: stageSaid(phases, began) } : {}),
      ...(skills.length > MOST_CHANGED ? { moreSkills: skills.length - MOST_CHANGED } : {}),
      gems: skills.slice(0, MOST_CHANGED).map(({ name, isNew, level, supports }) => ({
        skill: nameOf(name),
        ...(isNew ? { isNewSkill: true } : {}),
        ...(level !== null ? { usableUpToGemLevel: level } : {}),
        newSupports: supports.map((support) => ({
          name: nameOf(support.name),
          ...(support.instead !== null ? { insteadOf: nameOf(support.instead) } : {})
        }))
      }))
    }
  }
}

function targetSaid({ state, tree, build, whichBuild }: LiveFacts): Said {
  const { character } = state
  if (!build) {
    return { build: NO_TARGET[whichBuild] ?? 'none chosen' }
  }
  const phases = phasesOf(build)
  const level = character?.level ?? null
  const ofLevel = level === null ? null : phaseAtLevel(phases, level)
  const following = ofLevel ? (phases[phases.indexOf(ofLevel) + 1] ?? null) : null
  const stages = {
    ...(whichBuild === 'not-on-screen'
      ? { build: 'the one kept for this character, and not the one open in the app now' }
      : {}),
    stageOfTheirLevel: stageSaid(phases, ofLevel),
    ...(following ? { stageAfterIt: stageSaid(phases, following) } : {}),
    ...changedSaid(state, phases)
  }
  const taken = character?.taken
  const owner = taken && {
    taken,
    level,
    className: state.className,
    dropped: character.marked?.dropped,
    rooms: character.rooms,
    setPlaces: character.setPlaces,
    setsFull: character.setsFull,
    enteredAt: character.enteredAt
  }
  // The very points the screens walk on from.
  const walker = owner &&
    tree && { ...owner, taken: takenAsSaid(build, tree, { ...owner, said: character.said }) }
  const goal = walker && tree ? goalOf(build, tree, walker) : null
  if (!goal || !tree) {
    return { ...stages, way: 'not known' }
  }
  if (goal.isOtherClass) {
    return { ...stages, way: 'none: the target build is of another class' }
  }
  const { trees, activeTreeIndex } = build.sets
  const choices = attributesAt(trees, goal.phase?.selection.treeIndex ?? activeTreeIndex)
  const nodeOf = (id: number): Poe2TreeNode => asChosen(tree.nodes[String(id)]!, choices)
  const missing = [...goal.missing].sort((a, b) => a - b).map(nodeOf)
  const { left, inAscendancy } = missingOf(build, tree, goal)
  const named = missing.filter(({ kind }) => kind === 'keystone' || kind === 'notable')
  return {
    ...stages,
    walkingTo: stageSaid(phases, goal.phase),
    pointsMissing: left,
    ...(inAscendancy > 0 ? { ascendancyPointsMissing: inAscendancy } : {}),
    ...ascendancySaid({ build, tree, taken: owner?.taken ?? null }),
    ...(named.length > 0 ? { namedMissing: named.slice(0, MAX_MISSING).map(missingSaid) } : {}),
    ...(named.length > MAX_MISSING ? { namedMissingNotShown: named.length - MAX_MISSING } : {}),
    ...(goal.outside > 0 ? { theirPointsOutsideTheBuild: goal.outside } : {}),
    nextPoint: goal.next
      ? nextPointSaid(goal.next, nodeOf(goal.next.point).stats, (id) => pointSaid(nodeOf(id)))
      : noNextSaid(goal.left),
    ...(walker ? setsNowSaid(build, tree, walker) : {}),
    ...(goal.ahead
      ? {
          orderOfTheBuild: {
            pointsStillMissingUpToTheirLevel: goal.ahead.left,
            ...(goal.ahead.nextLevel !== null ? { nextOnesBeginAtLevel: goal.ahead.nextLevel } : {})
          }
        }
      : {})
  }
}

/** The person as they are now, made only of the game's own names, ids and numbers: never the
 *  character's name, a conversation, a place, an hour or a file's address. Null while neither the game
 *  told of them nor they kept a piece. */
export function liveTold(facts: LiveFacts): LiveTold | null {
  const { state, pieces, isWhoKnown } = facts
  if (!state.character && pieces.length === 0) {
    return null
  }
  const said: Record<Part, unknown> = {
    character: characterSaid(state),
    points: pointsSaid(facts),
    items: !isWhoKnown
      ? 'not known: the app keeps the items of each character apart and does not know yet which one is played'
      : pieces.length > 0
        ? pieces.map(itemSaid)
        : 'not known: they kept none in the app. Ask what they wear',
    numbers: numbersSaid(facts),
    target: targetSaid(facts),
    assumed: assumedSaid(facts),
    others: othersSaid(state),
    maps: mapsSaid(state)
  }
  return Object.fromEntries(
    // Escaped, so no text can close the block it is put in.
    PARTS.map((part) => [part, JSON.stringify(said[part]).replace(/</g, '\\u003c')])
  ) as LiveTold
}
