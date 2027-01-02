import type { LiveOption, LiveState, OwnNumbers } from '../../../../shared/poe2/live'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { treeIn } from '../../../../shared/poe2/build/build-view'
import { classNameId, type ClassNameId } from '../../../../shared/poe2/class-names'
import { baseClassOf } from '../../../../shared/poe2/live/game-class-names'
import { beginTogether, TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import { artName } from '../art/class-art'
import type { Poe2Texts } from '../i18n/texts'

/** "Lich · Level 37 · 61 points". The game's names of players are never in it. */
export function optionWords(
  { t }: Pick<Poe2Texts, 't'>,
  { className, level, points }: LiveOption
): string {
  return [
    className && artName(className),
    level !== null && t('level', { n: level }),
    points !== null && t(points === 1 ? 'pointCountOne' : 'pointCount', { n: points })
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Their words by id, also of one of whom nothing is known yet. Two alike are told apart by when each
 *  took its first point, which is how the app knows them. */
export function wordsOfAll(
  text: Pick<Poe2Texts, 't' | 'day'>,
  options: readonly LiveOption[]
): ReadonlyMap<string, string> {
  const all = options.map(
    (option) => [option.id, optionWords(text, option) || text.t('liveUnseen')] as const
  )
  return new Map(
    all.map(([id, words]) => {
      const isAlike = all.some((other) => other[0] !== id && other[1] === words)
      const [, date, time] = /^(\d{4}\/\d\d\/\d\d) (\d\d:\d\d)/.exec(id) ?? []
      return isAlike && date && time
        ? [id, `${words} · ${text.t('optionFirst', { date: text.day(date), time })}`]
        : [id, words]
    })
  )
}

/** Nothing is missing from the points nor waits for the person's answer. Where there is no room to say
 *  that some may be wrong, their number is left out. */
export const isLiveSure = (state: LiveState | null): boolean =>
  state?.character?.source === 'game-log' && state.missing === null && state.question === null

/** Why some of the points may be wrong, or null when they are sure: the same words wherever they show. */
export function doubtWords({ t }: Pick<Poe2Texts, 't'>, state: LiveState | null): string | null {
  if (state?.question) {
    return t('liveAskText')
  }
  return state?.missing ? t(state.missing === 'beginning' ? 'liveNoBeginning' : 'liveGap') : null
}

/** The same doubt in one short line, for beside the number it is about. Null once the person said how
 *  many they have, unless the app stopped seeing the game. */
export function shortDoubt(text: Pick<Poe2Texts, 't'>, state: LiveState): string | null {
  const { character, missing, question } = state
  const trouble = troubleWords(text, state)
  if (trouble || character?.said !== undefined || character?.marked !== undefined) {
    return trouble
  }
  return question
    ? text.t('liveAskText')
    : missing && text.t(missing === 'beginning' ? 'liveCheckBeginning' : 'liveCheckGap')
}

/** What the person's own numbers count, and where to see what the app cannot know. */
export function ownNumbersNote(
  { t }: Pick<Poe2Texts, 't'>,
  numbers: Extract<OwnNumbers, { status: 'calculated' }>,
  /** The Spirit has a sentence of its own there. */
  saysSpirit = false
): string {
  const { ownPieces: n } = numbers
  const counted = t(n === 1 ? 'livePiecesOne' : 'livePiecesSome', { n })
  const unsaid = unknownNote({ t }, numbers, saysSpirit)
  return unsaid ? `${counted} ${unsaid}` : counted
}

/** Where to see what the app cannot know. It goes alone with the last numbers worked out: what they
 *  counted may no longer be what the person has. */
export function unknownNote(
  { t }: Pick<Poe2Texts, 't'>,
  { progress, stats }: Pick<Extract<OwnNumbers, { status: 'calculated' }>, 'progress' | 'stats'>,
  saysSpirit = false
): string | null {
  return progress === 'unknown'
    ? t(saysSpirit || stats.resources.spirit !== null ? 'liveSeeResistances' : 'liveSeeInGame')
    : null
}

type Calculated = Extract<OwnNumbers, { status: 'calculated' }>

/** The elemental resistances are known, so there is something to put beside those of the game. */
export const canMatchGame = ({ progress }: Pick<Calculated, 'progress'>): boolean =>
  progress === 'end'

/** What of the campaign is in the numbers with nobody having said it, or may be missing. It always
 *  stands in sight, beside where to make them those of the game. */
export function bonusesNote(
  { t }: Pick<Poe2Texts, 't'>,
  {
    progress,
    bonusesAssumed,
    rewardsUnknown
  }: Pick<Calculated, 'progress' | 'bonusesAssumed' | 'rewardsUnknown'>
): string | null {
  return bonusesAssumed
    ? t('liveWithBonuses')
    : progress === 'end' && rewardsUnknown
      ? t('liveMayBeHigher')
      : null
}

/** The jewels of these are in no number. */
export const socketsNote = (
  { t }: Pick<Poe2Texts, 't'>,
  { emptySockets: n = 0 }: Pick<Calculated, 'emptySockets'>
): string | null => (n === 0 ? null : t(n === 1 ? 'liveEmptySocket' : 'liveEmptySockets', { n }))

/** Why the app no longer sees what the person does in the game, or null while it does. */
export function troubleWords({ t }: Pick<Poe2Texts, 't'>, state: LiveState): string | null {
  const why = {
    'no-game': state.character ? 'liveLost' : 'liveNoGame',
    'wrong-folder': 'liveWrongFolder',
    unreadable: 'liveUnreadable',
    silent: 'liveSilent',
    'odd-words': 'liveOddWords'
  } as const
  return state.trouble && t(why[state.trouble])
}

/** Whether what is wrong may be mended by choosing another folder. */
export const folderMayHelp = ({ trouble }: LiveState): boolean =>
  trouble === 'no-game' || trouble === 'wrong-folder' || trouble === 'silent'

const sameClass = (one: ClassNameId, other: ClassNameId): boolean =>
  baseClassOf(one) === baseClassOf(other)

/** Whether the person is playing a class that is not the one of this build. */
export function isOtherClass({ className }: LiveState, { character }: Poe2Build): boolean {
  const ofBuild = classNameId(character.ascendancy) ?? classNameId(character.className)
  return className !== null && ofBuild !== null && !sameClass(className, ofBuild)
}

/** Whether they begin so far apart in the tree that the build has no way for them: the same rule the
 *  Tree tab goes by. */
export function isElsewhere({ className }: LiveState, { character }: Poe2Build): boolean {
  const ofBuild = classNameId(character.ascendancy) ?? classNameId(character.className)
  return className !== null && ofBuild !== null && !beginTogether(className, ofBuild)
}

/** Whether the build was made for a tree the game no longer has. */
const isOfOldTree = (build: Poe2Build): boolean => {
  const version = treeIn(build, build.sets.activeTreeIndex)?.treeVersion
  return version !== undefined && version !== TREE_NOW
}

/** Why what is on the screen is not, or not only, what the game tells: one short sentence, or null
 *  while it is, and while the person never asked for it. */
export function notFollowingWords(
  text: Pick<Poe2Texts, 't'>,
  state: LiveState | null,
  build: Poe2Build | null,
  /** What the game tells is of another build of the same class. */
  isOfOther = false
): string | null {
  const { t } = text
  if (!state?.on || state.isReading) {
    return null
  }
  const [shown] = state.characters
  const trouble = troubleWords(text, state)
  if (!trouble && state.saidBuild && !state.character) {
    return t('liveNotSeenYet')
  }
  if (trouble || !shown || !state.character) {
    return trouble ?? t('liveWaiting')
  }
  if (state.question) {
    return t(state.question.isSwitch ? 'liveAnswerFirst' : 'liveSayWhich')
  }
  if (build && isOtherClass(state, build)) {
    if (state.isSupposed) {
      // Only the last one played: the new one of this build did nothing yet that the game writes. The
      // items still go by the build of that last one.
      return t('liveNotSeenOther')
    }
    return t('liveOtherCharacter', { character: optionWords(text, { ...shown, points: null }) })
  }
  if (isOfOther) {
    return t('liveOtherBuild', { character: optionWords(text, { ...shown, points: null }) })
  }
  if (state.missing && state.character.said === undefined) {
    return t(state.missing === 'beginning' ? 'liveCheckBeginning' : 'liveCheckGap')
  }
  return build && isOfOldTree(build) ? t('liveOldTree') : null
}

/** Right after turning it on: whom the app found, or what to do to be found. */
export function seenWords(text: Poe2Texts, state: LiveState, build: Poe2Build | null): string {
  const { t } = text
  const trouble = troubleWords(text, state)
  if (trouble) {
    return trouble
  }
  if (state.isReading) {
    return t('liveReading')
  }
  if (state.question) {
    return t('besideWhich')
  }
  const [shown] = state.characters
  if (!shown || !state.character) {
    return t('besideNone')
  }
  if (state.isSupposed && build && isOtherClass(state, build)) {
    return t('liveNotSeenOther')
  }
  const character = optionWords(text, { ...shown, points: null })
  return character
    ? t(state.isSupposed ? 'besideLast' : 'besideFound', { character })
    : t('besideNone')
}

/** How it is going, in one line. */
export function liveWords(text: Poe2Texts, state: LiveState): string {
  const { t } = text
  const trouble = troubleWords(text, state)
  if (trouble) {
    return trouble
  }
  const [shown] = state.characters
  if (shown && state.character) {
    return t('liveFollowing', { character: optionWords(text, shown) })
  }
  return t(state.isReading ? 'liveReading' : state.saidBuild ? 'liveNotSeenYet' : 'liveWaiting')
}
