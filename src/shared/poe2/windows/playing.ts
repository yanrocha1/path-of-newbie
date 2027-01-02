import { readNext, readTreeSets, type PlayingNext, type PlayingTreeSets } from './playing-sets'
import { readUnsaid, type PlayingUnsaid } from './playing-unsaid'
import { readAhead, readSpirit, type PlayingAhead, type PlayingSpirit } from './playing-ahead'
import { readJewels, readPlace, type PlayingJewels } from './playing-jewels'
import { readBoard, type PlayingBoard } from './playing-gear'
import { readPiece, type PlayingPiece } from './playing-piece'
import { readLack, type PlayingLack } from './playing-lack'
import { readTrials, type PlayingTrials } from './playing-trial'
import { readRoad, type PlayingRoad } from './playing-road'
import { readLevelNews, type PlayingLevelNews } from './playing-level'
import { POE2_TREE_VERSIONS, type Poe2TreeVersion } from '../build/build-types'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import type { GameLanguage } from '../game-language'
import type { OwnPlace } from '../live/own-pieces'
import { fields, listOf, oneOf, orNull, wholeOrNull, words, wordsOrNull } from './fields'
import { readTipView, type TipView } from './tip-view'

export const PLAYING_NUMBERS = [
  'life',
  'shield',
  'mana',
  'spirit',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'damage'
] as const
export type PlayingNumberId = (typeof PLAYING_NUMBERS)[number]

export type PlayingNumber = {
  readonly id: PlayingNumberId
  /** Null is not known: never zero. Of the Spirit, what is asked. */
  readonly value: number | null
  /** The limit of a resistance, or all the Spirit. */
  readonly of: number | null
  /** The check-up says that it falls short. */
  readonly short: boolean
  /** Whose the damage is, when it is not the player's own. */
  readonly whose?: 'minions' | 'oneMinion'
  /** Of what the damage is, in words. */
  readonly skill?: string
  /** Chaos damage does nothing to them: there is no number to show. */
  readonly immune?: true
  /** The damage is an estimate of the app, only a part, or cannot be calculated; and how or why, in words. */
  readonly is?: 'estimate' | 'part' | 'beyond'
  readonly why?: string
}

export { PLAYING_MARKS, type PlayingMark, type PlayingPiece } from './playing-piece'
export type { PlayingUnsaid }

/** A stage of the build, with the points of its own tree. */
export type PlayingStage = { readonly name: string; readonly points: number }

export type PlayingTree = PlayingTrials &
  PlayingTreeSets & {
    readonly version: Poe2TreeVersion
    readonly taken: readonly number[]
    /** Of the passive tree alone, as the game counts them, and how many the build ends with. */
    readonly count: number
    readonly total: number
    /** The build's stages in order, empty when it has none, and the one the character is in. */
    readonly stages: readonly PlayingStage[]
    readonly stage: number
    /** The stage being filled: the same one until it is whole, then the next. Null with nothing left. */
    readonly goal: number | null
    /** How many points until that stage is whole. */
    readonly left: number
    /** The points still to take, in order. */
    readonly ahead: readonly number[]
    /** The one of the ascendancy that this stage has and the person does not; its trials give it. */
    readonly ascendancy: number | null
    readonly offPath: number
    /** The person plays a class this build has no way for. */
    readonly elsewhere?: boolean
    /** The app does not know yet who plays this build: `doubt` says what to do for it to know. */
    readonly unseen?: boolean
    /** Nobody the app knows plays it yet: what is shown is where the build begins, and not where the
     *  person is. */
    readonly begins?: boolean
    /** The game is followed, and `doubt` only says that the build was made for an older tree. */
    readonly oldTree?: boolean
    readonly giveBack: number
    /** Which ones those are. */
    readonly leaving?: readonly number[]
    /** Worked out from the level, for nobody said which points are taken. */
    readonly estimated: boolean
    /** The number is the person's, with what the game told after they said it. */
    readonly corrected: boolean
    /** False when the game tells, so nothing has to be marked. */
    readonly markable: boolean
    /** A click on a point marks it, or takes the mark back, also while the game tells. */
    readonly clickable?: boolean
    /** Why the count may be wrong, or is no longer followed, in one short sentence of the person's
     *  language. */
    readonly doubt: string | null
    /** What the build chooses at the points that let one choose. */
    readonly attributes: Readonly<Record<'str' | 'dex' | 'int', readonly number[]>>
    /** What the build's author wrote about points of this stage. */
    readonly tips?: readonly { readonly point: number; readonly texts: readonly string[] }[]
  }

/** The name the person reads, and the English one, which the picture and the colour go by. */
export type PlayingGem = {
  readonly name: string
  readonly english: string
  readonly tip: TipView | null
}

export type PlayingSkill = PlayingGem & {
  /** Null when the build's file does not say it. */
  readonly level: number | null
  readonly supports: readonly PlayingGem[]
}

/** Everything the panel to play beside shows, in the app's words: the same in the tab and in the
 *  second screen. */
export type PlayingView = {
  /** Of the names of the game, which may not be the app's. */
  readonly gameLanguage: GameLanguage
  /** Of what the game says of them; the same as the names when missing. */
  readonly gameTexts?: GameLanguage
  readonly example: boolean
  readonly name: string
  /** The ascendancy, or the class before there is one. */
  readonly who: string
  readonly level: number | null
  /** The game is telling how the character is. */
  readonly following: boolean
  /** It is not, and there is something here to turn on for that. */
  readonly canFollow: boolean
  readonly canUndo: boolean
  /** The person marked something, so there is something to forget. */
  readonly byHand: boolean
  /** The last click changed more than its own point, and can be undone: for a moment. */
  readonly clicked?: { readonly n: number; readonly taken: boolean }
  /** The stage of the level, when the build has stages. */
  readonly stage: string | null
  readonly milestone: {
    readonly stage: string
    readonly level: number | null
    /** Gems that come in and go out of the main skill's group; both empty when nothing changes. */
    readonly comesIn: readonly string[]
    readonly goesOut: readonly string[]
  } | null
  readonly tree: PlayingTree | null
  readonly next: PlayingNext | null
  /** Missing while there is a point to spend: the title never says both. */
  readonly road?: PlayingRoad
  /** Missing while the last levels changed nothing that is still to be done. */
  readonly levelNews?: PlayingLevelNews
  /** Missing while nothing that comes will lack. */
  readonly ahead?: PlayingAhead
  readonly skill: PlayingSkill | null
  readonly numbers: readonly PlayingNumber[]
  /** What the numbers are made of, or what is missing to have them. */
  readonly numbersNote: string | null
  /** That note says only what was counted, with no doubt in it. */
  readonly isCounted?: boolean
  /** The person's own, those of the finished build, or none while no piece of theirs is known. */
  readonly numbersAre?: 'mine' | 'target' | 'no-pieces'
  /** The weapons they are with, only when those are not the ones on the board. */
  readonly numbersSet?: 1 | 2
  /** What is on the screen meanwhile are the last ones. */
  readonly calculating: boolean
  /** What of the campaign is in the numbers, or may be missing, and nobody confirmed. */
  readonly bonusesNote?: string
  /** That can be settled with the numbers the game shows. */
  readonly canMatch?: true
  /** Sockets with no jewel in the app, in words. */
  readonly socketsNote?: string
  /** Missing while all the Spirit asked fits. */
  readonly spirit?: PlayingSpirit
  /** The numbers and pieces are of this other stage, which the person is looking at. */
  readonly otherStage: string | null
  readonly pieces: readonly PlayingPiece[]
  readonly swapFirst: ItemSlot | null
  /** Whose these pieces are; absent in the example, which is of nobody. */
  readonly board?: PlayingBoard
  /** What the build's file does not bring and the app does not know yet; absent with nothing so. */
  readonly unsaid?: PlayingUnsaid
  /** Null while the check-up has not answered. */
  readonly lacks: readonly PlayingLack[] | null
  /** The item copied last, while what was said of it is still of this build; `off` when the person
   *  does not use it. `worn`: where the person just said they wear it. */
  readonly copied: { readonly id: string; readonly worn: OwnPlace | null } | 'none' | 'off'
  readonly jewels?: PlayingJewels
  /** The character a piece put on goes to, when the person has more than one. */
  readonly wearer: string | null
}

const NAME = 80
const LINE = 200
/** How a damage was estimated, whole. */
const WHY = 1200
export const MOST_POINTS = 400
const MOST_STAGES = 40
const MOST_TIPS = 200
/** The author's words, and for which levels they are. */
const TIP = 640
const MOST_NUMBER = 10_000_000

export const readPoint = (raw: unknown): number | null =>
  Number.isInteger(raw) && Number(raw) > 0 && Number(raw) < 1_000_000 ? Number(raw) : null
const points = (raw: unknown): readonly number[] => listOf(raw, MOST_POINTS, readPoint)
const names = (raw: unknown, most: number, limit = NAME): readonly string[] =>
  listOf(raw, most, (one) => wordsOrNull(one, limit))
const count = (raw: unknown): number => Math.max(0, wholeOrNull(raw, MOST_POINTS) ?? 0)
export function readLevel(raw: unknown): number | null {
  const level = wholeOrNull(raw, 100)
  return level !== null && level > 0 ? level : null
}

function readStage(raw: unknown): PlayingStage {
  const from = fields(raw, 'stage')
  return { name: words(from.name, NAME), points: count(from.points) }
}

function readPointTip(raw: unknown): { point: number; texts: readonly string[] } | null {
  const from = fields(raw, 'tip')
  const point = readPoint(from.point)
  return point === null ? null : { point, texts: names(from.texts, 12, TIP) }
}

function readTree(raw: unknown): PlayingTree | null {
  const from = fields(raw, 'tree')
  const version = oneOf(POE2_TREE_VERSIONS, from.version)
  const chosen = fields(from.attributes, 'attributes')
  return (
    version && {
      version,
      taken: points(from.taken),
      count: count(from.count),
      total: count(from.total),
      stages: listOf(from.stages, MOST_STAGES, readStage),
      stage: count(from.stage),
      goal: wholeOrNull(from.goal, MOST_STAGES),
      left: count(from.left),
      ahead: points(from.ahead),
      ascendancy: readPoint(from.ascendancy),
      ...readTrials(from),
      offPath: count(from.offPath),
      ...(from.elsewhere === true && { elsewhere: true }),
      ...(from.unseen === true && { unseen: true }),
      ...(from.begins === true && { begins: true }),
      ...(from.oldTree === true && { oldTree: true }),
      giveBack: count(from.giveBack),
      ...(from.leaving !== undefined && { leaving: points(from.leaving) }),
      estimated: from.estimated === true,
      corrected: from.corrected === true,
      markable: from.markable === true,
      ...(from.clickable === true && { clickable: true }),
      doubt: wordsOrNull(from.doubt, LINE),
      attributes: {
        str: points(chosen.str),
        dex: points(chosen.dex),
        int: points(chosen.int)
      },
      ...(from.tips !== undefined && { tips: listOf(from.tips, MOST_TIPS, readPointTip) }),
      ...readTreeSets(from, points)
    }
  )
}

function readGem(raw: unknown): PlayingGem {
  const from = fields(raw, 'gem')
  return {
    name: words(from.name, NAME),
    english: words(from.english, NAME),
    tip: readTipView(from.tip)
  }
}

function readSkill(raw: unknown): PlayingSkill {
  const from = fields(raw, 'skill')
  return {
    ...readGem(raw),
    level: readLevel(from.level),
    supports: listOf(from.supports, 8, readGem)
  }
}

function readNumber(raw: unknown): PlayingNumber | null {
  const from = fields(raw, 'number')
  const id = oneOf(PLAYING_NUMBERS, from.id)
  const whose = oneOf(['minions', 'oneMinion'], from.whose)
  const skill = wordsOrNull(from.skill, NAME)
  const is = oneOf(['estimate', 'part', 'beyond'], from.is)
  const why = wordsOrNull(from.why, WHY)
  return (
    id && {
      ...(whose && { whose }),
      ...(skill && { skill }),
      ...(from.immune === true && { immune: true as const }),
      ...(is && { is }),
      ...(why && { why }),
      id,
      value: wholeOrNull(from.value, MOST_NUMBER),
      of: wholeOrNull(from.of, MOST_NUMBER),
      short: from.short === true
    }
  )
}

/** Rebuilds the panel field by field, as everything that goes to another window. */
export function readPlaying(raw: unknown): PlayingView | null {
  return orNull(raw, (given) => {
    const from = fields(given, 'panel')
    const levelNews = orNull(from.levelNews, readLevelNews)
    const ahead = orNull(from.ahead, readAhead)
    const spirit = orNull(from.spirit, readSpirit)
    const bonusesNote = wordsOrNull(from.bonusesNote, LINE)
    const socketsNote = wordsOrNull(from.socketsNote, LINE)
    const clicked = orNull(from.clicked, (one) => {
      const click = fields(one, 'click')
      return { n: count(click.n), taken: click.taken === true }
    })
    return {
      gameLanguage: from.gameLanguage === 'pt' ? 'pt' : 'en',
      ...(from.gameTexts === 'pt' || from.gameTexts === 'en' ? { gameTexts: from.gameTexts } : {}),
      example: from.example === true,
      name: words(from.name, NAME),
      who: words(from.who, NAME),
      level: readLevel(from.level),
      following: from.following === true,
      canFollow: from.canFollow === true,
      canUndo: from.canUndo === true,
      byHand: from.byHand === true,
      ...(clicked && { clicked }),
      stage: wordsOrNull(from.stage, NAME),
      milestone: orNull(from.milestone, (one) => {
        const next = fields(one, 'stage')
        return {
          stage: words(next.stage, NAME),
          level: readLevel(next.level),
          comesIn: names(next.comesIn, 12),
          goesOut: names(next.goesOut, 12)
        }
      }),
      tree: orNull(from.tree, readTree),
      next: orNull(from.next, readNext),
      road: orNull(from.road, readRoad) ?? undefined,
      ...(levelNews && { levelNews }),
      ...(ahead && { ahead }),
      skill: orNull(from.skill, readSkill),
      numbers: listOf(from.numbers, PLAYING_NUMBERS.length, readNumber),
      numbersNote: wordsOrNull(from.numbersNote, LINE),
      numbersAre: oneOf(['mine', 'target', 'no-pieces'], from.numbersAre) ?? 'target',
      ...((from.numbersSet === 1 || from.numbersSet === 2) && { numbersSet: from.numbersSet }),
      calculating: from.calculating === true,
      ...(bonusesNote && { bonusesNote }),
      ...(from.canMatch === true && { canMatch: true as const }),
      ...(socketsNote && { socketsNote }),
      ...(spirit && { spirit }),
      otherStage: wordsOrNull(from.otherStage, NAME),
      pieces: listOf(from.pieces, ITEM_SLOTS.length, readPiece),
      swapFirst: oneOf(ITEM_SLOTS, from.swapFirst),
      ...(from.board !== undefined && { board: readBoard(from.board) }),
      ...(from.unsaid !== undefined && { unsaid: readUnsaid(from.unsaid) }),
      // Not a list is not known, which is another thing than nothing missing.
      lacks: Array.isArray(from.lacks) ? listOf(from.lacks, 5, readLack) : null,
      copied:
        oneOf(['none', 'off'], from.copied) ??
        orNull(from.copied, (one) => {
          const item = fields(one, 'item')
          return { id: words(item.id, NAME), worn: readPlace(item.worn) }
        }) ??
        'none',
      ...(from.jewels !== undefined && { jewels: readJewels(from.jewels) }),
      wearer: wordsOrNull(from.wearer, NAME)
    }
  })
}
