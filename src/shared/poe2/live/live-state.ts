import type { LiveMap } from './live-map'
import type { ItemSlot } from '../highlight-targets'
import type { ClassNameId } from '../class-names'
import type {
  Poe2Attributes,
  Poe2CalculatedStats,
  Poe2EngineUnavailableReason,
  Poe2FittedAttributes
} from '../engine'
import type { CharacterShots } from './character-shots'
import type { LevelingActId } from '../leveling/leveling-types'
import type { PointClues } from '../leveling/points-purse'
import type { Poe2LiveCharacter } from './live-character'
import type { LevelDone, LevelNews } from './level-news'
import type { AheadWhere, LiveAhead } from './look-ahead'
import { isRoom, isWeaponSet, type WeaponSet } from './said-rooms'
import { isJewelSlot, isOwnSlot } from './own-pieces'
import type {
  JewelSlot,
  LastPut,
  OwnPieces,
  OwnPlace,
  OwnSlot,
  PiecesGiven,
  PiecesMoved,
  WeaponPass,
  WornPiece
} from './own-pieces'

export const POE2_LIVE_CHANNELS = {
  // The app's window asks.
  get: 'poe2Live:get',
  setOn: 'poe2Live:setOn',
  setAi: 'poe2Live:setAi',
  chooseFolder: 'poe2Live:chooseFolder',
  answer: 'poe2Live:answer',
  correct: 'poe2Live:correct',
  mark: 'poe2Live:mark',
  undoMark: 'poe2Live:undoMark',
  sayRoom: 'poe2Live:sayRoom',
  levelDone: 'poe2Live:levelDone',
  numbers: 'poe2Live:numbers',
  lastNumbers: 'poe2Live:lastNumbers',
  numbersWith: 'poe2Live:numbersWith',
  sayAttributes: 'poe2Live:sayAttributes',
  ahead: 'poe2Live:ahead',
  whereToGet: 'poe2Live:whereToGet',
  shots: 'poe2Live:shots',
  getPieces: 'poe2Live:getPieces',
  wear: 'poe2Live:wear',
  undoWear: 'poe2Live:undoWear',
  rightPlace: 'poe2Live:rightPlace',
  passWeapons: 'poe2Live:passWeapons',
  takeOff: 'poe2Live:takeOff',
  sayBare: 'poe2Live:sayBare',
  givePieces: 'poe2Live:givePieces',
  forgetPieces: 'poe2Live:forgetPieces',
  movePieces: 'poe2Live:movePieces',
  playing: 'poe2Live:playing',
  // It is told.
  changed: 'poe2Live:changed',
  piecesChanged: 'poe2Live:piecesChanged'
} as const

/** What the app's window may ask; the two that are told only go the other way. */
export const POE2_LIVE_HANDLED: readonly string[] = Object.values(POE2_LIVE_CHANNELS).filter(
  (channel) =>
    channel !== POE2_LIVE_CHANNELS.changed && channel !== POE2_LIVE_CHANNELS.piecesChanged
)

/** One of the person's characters as the log tells it. It never carries a name. */
export type LiveOption = {
  readonly id: string
  readonly className: ClassNameId | null
  readonly level: number | null
  /** How many points it has, when that is known. */
  readonly points: number | null
  /** When the game last told of it; only in the list of all of them. */
  readonly playedAt?: string
}

export type LiveTrouble =
  /** The game was not found on this PC. */
  | 'no-game'
  /** The folder the person chose is not the game's. */
  | 'wrong-folder'
  /** The log or the tree could not be read. */
  | 'unreadable'
  /** The game is open and writes nothing for longer than it ever does. */
  | 'silent'
  /** The game tells of levels or points in words, or of a tree, that the app does not know. */
  | 'odd-words'

/** The last time somebody took one point of the Atlas, or gave it back. */
export type AtlasHeard = {
  /** A character (`LiveOption.id`); null when the log did not tell which. */
  readonly who: string | null
  readonly tree: string
  readonly point: number
  readonly taken: boolean
  /** By the game's clock, as it writes it. */
  readonly at: string
}

export type LiveState = {
  /** The person let the app read the game's log. */
  readonly on: boolean
  /** Whether the AI is told of the character with each message. `unasked` tells it nothing. */
  readonly ai: 'on' | 'off' | 'unasked'
  /** The first reading is not done yet. */
  readonly isReading: boolean
  /** On by itself since the first opening, and the person was not told yet. */
  readonly untold?: boolean
  /** The AI needed to know of the character to answer, and what lets it is turned off. Until the app
   *  closes or the person turns it on. */
  readonly aiMissed?: boolean
  readonly trouble: LiveTrouble | null
  readonly character: Poe2LiveCharacter | null
  readonly className: ClassNameId | null
  /** How far this character got in the campaign, by the areas the game made for them. Missing until it
   *  told of one since the app reads them. */
  readonly campaign?: {
    /** The highest act: 7 is the endgame. */
    readonly act: LevelingActId | null
    readonly actNow: LevelingActId | null
    /** The highest level of an area, the towns left out. */
    readonly area: number | null
    /** The bonuses the game wrote as taken, by the ids of the campaign table. */
    readonly rewards: readonly string[]
    /** Those it surely did not write yet. Missing while something of this character may be too. */
    readonly absent?: readonly string[]
    /** The trials of the ascendancy the game wrote as passed, while they were played. */
    readonly trials?: number
  }
  /** Missing while nobody is followed. */
  readonly clues?: PointClues
  /** What the log does not tell: the first points of this character, or some in between. */
  readonly missing: 'beginning' | 'middle' | null
  /** The only thing asked, when the log alone cannot tell which character this is. */
  readonly question: {
    readonly id: string
    /** A point came that does not go with the character shown, the first of the options: did the
     *  person change? Otherwise it is only which of the options they are. */
    readonly isSwitch: boolean
    readonly options: readonly LiveOption[]
  } | null
  /** All of them, the one shown first, to change it by hand. */
  readonly characters: readonly LiveOption[]
  /** Nothing told yet which of them came in: the one shown is the last played or, after the person
   *  brought a build, the one that goes with it. */
  readonly isSupposed?: boolean
  /** The person themself said that it is this one. */
  readonly isSaid?: boolean
  /** The kept build the person said they are playing, or put on the screens by hand, until the game shows
   *  anything newer. `character` is null when it is played with none of those the app knows. */
  readonly saidBuild?: string
  /** The game showed another of them, by ids, and the app went along. Until the person says otherwise. */
  readonly switched?: { readonly id: string; readonly from: string; readonly to: string }
  /** What the build asks since the last level the person marked as done; missing with nothing to do. */
  readonly levelNews?: LevelNews
  /** When this character last died, by the game's clock, since it was opened. Never where, nor to what.
   *  Only for the app's own window: the AI and the other windows are not told. */
  readonly death?: string
  /** For the app's own window too, in the order of the log. Missing while it told of none. */
  readonly atlas?: readonly AtlasHeard[]
  /** For the app's own window too. `level`: whole minutes at this level with the game open. `since`:
   *  the hour of the first sign of the game today. Null is what the app cannot tell. */
  readonly playTime?: {
    readonly level: number | null
    readonly since: string | null
    readonly isOpen: boolean
  }
  /** The ones this character left in these hours, the last one first. */
  readonly maps?: readonly LiveMap[]
}

export const LIVE_OFF: LiveState = {
  on: false,
  ai: 'unasked',
  isReading: false,
  trouble: null,
  character: null,
  className: null,
  missing: null,
  question: null,
  characters: []
}

const SOURCES: readonly Poe2LiveCharacter['source'][] = ['game-log', 'build-file', 'by-hand']
/** More than any character can have. */
const MOST_POINTS = 400

/** Rebuilt field by field, for a window that only shows it. */
export function readLiveCharacter(raw: unknown): Poe2LiveCharacter | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  const { level, taken, source, at } = raw as Record<string, unknown>
  const known = SOURCES.find((one) => one === source)
  return known
    ? {
        level:
          Number.isInteger(level) && Number(level) > 0 && Number(level) <= 100
            ? Number(level)
            : null,
        taken: Array.isArray(taken)
          ? taken.filter((id): id is number => Number.isInteger(id)).slice(0, MOST_POINTS)
          : null,
        source: known,
        at: typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : null
      }
    : null
}

/** `question` is the id of the one answered, or null when the person changes it on their own. */
export type LiveAnswer = { readonly question: string | null; readonly option: string }

const LONGEST_ID = 80
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= LONGEST_ID

export function isPiecesGiven(value: unknown): value is PiecesGiven {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { from, to, ...rest } = value as Record<string, unknown>
  return (from === '' || isId(from)) && (to === null || isId(to)) && Object.keys(rest).length === 0
}

export function isPiecesMoved(value: unknown): value is PiecesMoved {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { from, to, slot, ...rest } = value as Record<string, unknown>
  return (
    isId(from) &&
    isId(to) &&
    from !== to &&
    (slot === null || isOwnSlot(slot) || isJewelSlot(slot)) &&
    Object.keys(rest).length === 0
  )
}

export function isLiveAnswer(value: unknown): value is LiveAnswer {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { question, option, ...rest } = value as Record<string, unknown>
  return (question === null || isId(question)) && isId(option) && Object.keys(rest).length === 0
}

/** Points marked as taken, or as not taken, in the character the person saw (`LiveOption.id`). */
export type PointClick = {
  readonly of: string
  readonly taken: boolean
  readonly points: readonly number[]
  /** Of those, the ones the number the person typed already stood for. */
  readonly counted?: readonly number[]
}

const isPoints = (value: unknown): value is readonly number[] =>
  Array.isArray(value) && value.length <= MOST_POINTS && value.every((id) => Number.isInteger(id))

export function isPointClick(value: unknown): value is PointClick {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { of, taken, points, counted, ...rest } = value as Record<string, unknown>
  return (
    isId(of) &&
    typeof taken === 'boolean' &&
    isPoints(points) &&
    points.length > 0 &&
    (counted === undefined || isPoints(counted)) &&
    Object.keys(rest).length === 0
  )
}

/** How many points the person read in the game that a set still takes; null takes that back. */
export type RoomSaid = {
  readonly of: string
  readonly set: WeaponSet
  readonly open: number | null
}

export function isRoomSaid(value: unknown): value is RoomSaid {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { of, set, open, ...rest } = value as Record<string, unknown>
  return (
    isId(of) &&
    isWeaponSet(set) &&
    (open === null || isRoom(open)) &&
    Object.keys(rest).length === 0
  )
}

/** `whole`: the engine does not know it. `around`: it changes the points around it by a number the
 *  engine has no table for, as the timeless ones do. */
export type JewelLeftOut = {
  readonly slot: JewelSlot
  readonly lines: readonly string[]
  readonly what: 'whole' | 'around' | 'lines'
}

/** The character as they are now, measured with what is known of them. */
export type OwnNumbers =
  | {
      readonly status: 'calculated'
      readonly stats: Poe2CalculatedStats
      /** How many of the person's pieces are counted. The other places count as empty; the skills are
       *  those of the build their level already allows. */
      readonly ownPieces: number
      /** Theirs that the engine could not read: these places count as empty. */
      readonly unread: readonly OwnSlot[]
      /** Of their jewels, what is not in the numbers. */
      readonly jewels?: readonly JewelLeftOut[]
      /** The build knows nothing of the person's ascendancy, so its points are not counted. */
      readonly withoutAscendancy: boolean
      /** How far the level alone tells they are in the campaign, which takes from the resistances. When
       *  `unknown`, what depends on it is null. */
      readonly progress: 'start' | 'unknown' | 'end'
      /** Nobody knows whether they took some bonus of the campaign: it is not counted, and the elemental
       *  resistances or the Spirit may be higher. */
      readonly rewardsUnknown?: true
      /** And that is all of after the campaign: the others they matched with the game. */
      readonly restUnknown?: true
      /** Some bonus that is the same for everybody is counted only because its act is behind. */
      readonly bonusesAssumed?: true
      /** Sockets they took in the tree with no jewel of theirs in the app. */
      readonly emptySockets?: number
      /** Strength, Dexterity and Intelligence are an estimate while `free` points of any attribute have
       *  their choice untold. `said`: they go by the numbers the person read in the game. */
      readonly attributes?: Poe2FittedAttributes & { readonly said: boolean }
    }
  | {
      readonly status: 'not-calculated'
      readonly reason: Poe2EngineUnavailableReason | 'not-known' | 'replaced' | 'no-pieces'
    }

/** One place of the build, in one of its sets of items. */
export type GoalPlace = {
  readonly slot: ItemSlot
  readonly weaponSet: WeaponSet
  readonly itemSetId: string
}

export type LastOwnNumbers = Extract<OwnNumbers, { status: 'calculated' }>

export type Poe2LiveApi = {
  get: () => Promise<LiveState>
  setOn: (on: boolean) => Promise<LiveState>
  setAi: (ai: boolean) => Promise<LiveState>
  /** The system's own picker: the screen never says a path. */
  chooseFolder: () => Promise<LiveState>
  answer: (answer: LiveAnswer) => Promise<LiveState>
  /** How many tree points the character shown has; null to go by the game alone again. */
  correct: (points: number | null) => Promise<LiveState>
  /** One click: these points were taken, or no longer are. The game's word still comes first. */
  mark: (click: PointClick) => Promise<LiveState>
  /** Puts back the last click in that character. */
  undoMark: (of: string) => Promise<LiveState>
  /** In the character they saw. */
  sayRoom: (said: RoomSaid) => Promise<LiveState>
  /** The person came in with a character the game told nothing of yet: of which kept build it is. */
  playing: (build: string) => Promise<LiveState>
  /** The person did what the level changed. */
  levelDone: (done: LevelDone) => Promise<LiveState>
  onChanged: (callback: (state: LiveState) => void) => () => void
  /** Of their level, points and pieces, with the skills their level allows. */
  numbers: (weaponSet?: WeaponSet) => Promise<OwnNumbers>
  /** The three attributes as the game shows them, or null to go by the estimate again. In the character
   *  they saw. False when they could not be kept. */
  sayAttributes: (said: Poe2Attributes | null, of: string | null) => Promise<boolean>
  /** Those measured last, also before the app was closed; null when they are of another build, character
   *  or pieces. */
  lastNumbers: (weaponSet: WeaponSet) => Promise<LastOwnNumbers | null>
  /** The same person with the piece the build asks for in that one place, to put beside `numbers`. */
  numbersWith: (place: GoalPlace) => Promise<OwnNumbers>
  /** What the build will ask that they do not have yet, and the Spirit that does not fit. Null when it
   *  could not be measured now. */
  ahead: () => Promise<LiveAhead | null>
  /** The mods that give what `ahead` said last, in the pieces they wear. */
  whereToGet: () => Promise<AheadWhere>
  /** How each character was and is, only from this PC. */
  shots: () => Promise<readonly CharacterShots[]>
  getPieces: () => Promise<OwnPieces>
  /** Several at once are one change, and one undo takes them all back. `of`, here and below: the
   *  character on the screen (`OwnPieces.character`). When it is another by then, nothing changes. */
  wear: (pieces: readonly WornPiece[], of: string | null) => Promise<OwnPieces>
  /** `last`: only the change that left this there. Without it, the last one, whatever it was. */
  undoWear: (of: string | null, last?: LastPut | null) => Promise<OwnPieces>
  /** The piece just put in its place is in the place `to`: what was in each one before comes back. One
   *  undo takes both back. */
  rightPlace: (piece: WornPiece, to: OwnPlace, of: string | null) => Promise<OwnPieces>
  /** All of them in one change, or none when one is not where it was or finds its place taken. */
  passWeapons: (passes: readonly WeaponPass[], of: string | null) => Promise<OwnPieces>
  /** Leaves these places to the build's own pieces; `undoWear` puts them back. */
  takeOff: (slots: readonly OwnPlace[], of: string | null) => Promise<OwnPieces>
  /** They wear nothing in these places, until a piece is put there. */
  sayBare: (slots: readonly OwnSlot[], of: string | null) => Promise<OwnPieces>
  /** Says whose the pieces with nobody are. */
  givePieces: (given: PiecesGiven) => Promise<OwnPieces>
  /** Those of every character; `undoWear` right after puts them back. */
  forgetPieces: () => Promise<OwnPieces>
  /** From one character to another. */
  movePieces: (moved: PiecesMoved) => Promise<OwnPieces>
  onPiecesChanged: (callback: (pieces: OwnPieces) => void) => () => void
}
