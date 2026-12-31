import {
  clueOf,
  ENDGAME_ACT,
  type GemWarnings,
  type LevelingActId,
  type LevelingGain,
  type LevelingPiece,
  type LevelingSpoiler,
  type LevelingStep,
  type LevelingText,
  type StepClue,
  withoutCampaignNames
} from '../../../../shared/poe2/leveling'
import { cutAtWord } from '../../../../shared/poe2/cut-at-word'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { useGameWords } from '../game-tip/use-game-words'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLeveling } from './leveling-store'
import { heldName, neededOf, placeOf } from './piece-words'
import { useShownPlaces } from './shown-places'
import { shortBonus, shortOption } from './short-names'

/** Their short name leaves out what they are of. */
const SHORTENED: ReadonlySet<LevelingGain> = new Set(['fire', 'cold', 'lightning', 'points'])

/** The beginning of what an author wrote of a piece: enough to know which one. */
const LONGEST_SAID = 80

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n))

/** What the button says of each kind once it is done. */
const DID = {
  bonus: 'levelTook',
  ascendancy: 'levelTook',
  gem: 'levelPlaced',
  support: 'levelPlaced',
  points: 'levelPlaced',
  piece: 'levelSwapped',
  flask: 'levelSwapped'
} as const satisfies Record<LevelingStep['kind'], TextKey>

const isSpread = (step: LevelingStep): boolean => step.kind === 'points' && step.isSpread === true
/** Points that come a few at a time are not of one level: it is where the last of them comes. */
export const levelKeyOf = (step: LevelingStep): 'levelUntil' | 'levelShort' =>
  isSpread(step) ? 'levelUntil' : 'levelShort'

/** Of a point that only may be there the person says that it is not: spent, the game shows it. */
const isUnsure = (step: LevelingStep): boolean => step.kind === 'points' && step.isMaybe === true
export const didOf = (step: LevelingStep): TextKey =>
  isUnsure(step) ? 'levelNoPoint' : DID[step.kind]
export const doneOf = (step: LevelingStep): TextKey =>
  step.state === 'seen' ? 'levelSeen' : isUnsure(step) ? 'levelSaidNoPoint' : 'levelDone'

/** "First ascension: 2 points": the road has room for what comes before. */
const nameAndRest = (title: string): readonly [string, string | null] => {
  const [name = title, ...rest] = title.split(': ')
  return [name, rest.length > 0 ? rest.join(': ') : null]
}

const CLUES = {
  boss: 'levelClueBoss',
  'boss-optional': 'levelClueBossOptional',
  'boss-on-the-way': 'levelClueBossOnTheWay',
  delivery: 'levelClueDelivery',
  favor: 'levelClueFavor',
  search: 'levelClueSearch',
  visit: 'levelClueVisit',
  test: 'levelClueTest',
  talk: 'levelClueTalk',
  encounters: 'levelClueEncounters'
} as const satisfies Record<StepClue, TextKey>

export type StepNote = {
  /** Under the title, the same in Leveling and in Playing. */
  readonly text: string | null
  /** The same, in parts. */
  readonly parts: readonly string[]
  /** How it is done, with spoilers on: shown by the button, it would push the screen down. */
  readonly how: string | null
  /** Its place is known and does not show. */
  readonly hides: boolean
}

export type StepWords = {
  readonly name: string
  /** Under the name, on the road. */
  readonly small: string | null
  readonly why: string | null
}

export type LevelingWords = {
  readonly text: (words: LevelingText) => string
  readonly act: (id: LevelingActId) => string
  readonly step: (step: LevelingStep) => StepWords
  readonly gem: (english: string) => string
  readonly note: (step: LevelingStep) => StepNote
  /** Null with spoilers off, unless the person asked for the place of this one. */
  readonly spoiler: (step: LevelingStep) => LevelingSpoiler | null
}

/** Its place, and that another piece goes there where the author only described it. */
const newOr = (step: LevelingPiece, t: ReturnType<typeof useText>['t']): string =>
  step.said ? t('levelNewPiece', { place: placeOf(step, t) }) : placeOf(step, t)

function nameOf(
  step: LevelingStep,
  t: ReturnType<typeof useText>['t'],
  text: LevelingWords['text'],
  words: GameWords
): string {
  switch (step.kind) {
    case 'bonus':
      return text(shortBonus(step))
    case 'ascendancy':
      return nameAndRest(text(step.title))[0]
    case 'gem':
    case 'support':
      return words.name('gems', step.gem)
    case 'piece':
      return step.swaps
        ? t('levelSwap')
        : step.unique
          ? words.name('uniques', step.unique)
          : newOr(step, t)
    case 'points':
      return step.take > 0
        ? t(step.take === 1 ? 'levelPointOne' : 'levelPoints', { n: step.take })
        : step.back > 0 || !step.moves
          ? t(step.back === 1 ? 'levelBackOne' : 'levelBack', { n: step.back })
          : t(step.moves === 1 ? 'levelMovesOne' : 'levelMoves', { n: step.moves })
    case 'flask':
      return t('levelFlask')
  }
}

/** `inList`: the list calls a piece by its own name, as the one that leaves beside it, and shows the
 *  level, the skill and what leaves apart from the note. It never names a place with spoilers off, not even one asked for on the road. */
export function useLevelingWords(inList = false): LevelingWords {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const shown = useShownPlaces((state) => state.steps)
  const plan = useLeveling((state) => state.plan)
  const words = useGameWords()
  const text = (one: LevelingText): string => one[language]
  const gem = (english: string): string => words.name('gems', english)
  const calledIn = ({ unique, base }: Pick<LevelingPiece, 'unique' | 'base'>): string =>
    unique
      ? words.name('uniques', unique)
      : base
        ? words.name('bases', base)
        : t('levelOtherWeapon')
  const piece = (step: LevelingPiece): string =>
    step.swaps
      ? t('levelSwap')
      : step.unique
        ? words.name('uniques', step.unique)
        : step.base
          ? words.name('bases', step.base)
          : (heldName(step, t, words) ?? newOr(step, t))

  const pointName = ({ id, name }: { id: number; name: string }): string => words.point(id, name)

  const withSupports = ({ act, gem: name }: LevelingStep & { kind: 'gem' }): readonly string[] => {
    const skill = plan?.acts.find(({ id }) => id === act)?.skills.find((one) => one.gem === name)
    return skill && skill.supports.length > 0
      ? [t('levelWith', { names: skill.supports.map((one) => gem(one.gem)).join(', ') })]
      : []
  }
  /** What it takes for the gem to work, before all else that is said of it. */
  const warningsOf = (step: GemWarnings & { kind: string }): readonly string[] => {
    const { needs, spirit } = step
    // A support is cut as any other: only its skill is of the ascendancy.
    const given = step.kind === 'gem' ? step.given : undefined
    return [
      ...(given ? [t('levelFromAscension', { n: given.upTo / 2 })] : []),
      ...(needs ? [neededOf(needs, t, words)] : []),
      ...(spirit
        ? [
            t(
              spirit.isOpen
                ? 'levelSpiritOpen'
                : spirit.ofPieces
                  ? 'levelSpiritPieces'
                  : 'levelSpirit',
              { asks: spirit.asks, has: spirit.has }
            )
          ]
        : [])
    ]
  }
  const spoiler = (step: LevelingStep): LevelingSpoiler | null =>
    (step.kind === 'bonus' || step.kind === 'ascendancy') &&
    (spoilers || (!inList && shown.has(step.id)))
      ? step.spoiler
      : null
  const isPlaced = (step: LevelingStep): boolean =>
    (step.kind === 'bonus' || step.kind === 'ascendancy') &&
    Boolean(step.spoiler?.area || step.spoiler?.target || step.spoiler?.how)

  const saidOf = (said: string): string => {
    const line = said.replaceAll(/\s+/g, ' ').trim()
    return cutAtWord(spoilers ? line : withoutCampaignNames(line), LONGEST_SAID, '…')
  }

  const moreOf = (step: LevelingStep): readonly string[] => {
    switch (step.kind) {
      case 'bonus':
        // The options say the rest of a bonus to choose.
        return !step.choice && step.gains.some((gain) => SHORTENED.has(gain))
          ? [text(step.title)]
          : []
      case 'ascendancy': {
        const rest = nameAndRest(text(step.title))[1]
        return rest ? [rest] : []
      }
      case 'gem':
      case 'support':
        return [
          ...warningsOf(step),
          ...(step.kind === 'support' && !inList
            ? [t('levelSupportOf', { name: gem(step.skill) })]
            : []),
          ...(step.instead && !inList ? [t('playInsteadOf', { names: gem(step.instead) })] : []),
          ...(step.kind === 'gem' && !step.instead && !inList ? withSupports(step) : []),
          ...(step.kind === 'support' && Math.round(step.damage ?? 0) !== 0
            ? [t('levelDamage', { n: signed(Math.round(step.damage ?? 0)) })]
            : [])
        ]
      case 'piece':
        if (step.swaps) {
          return [t('levelSwapHow', { first: calledIn(step), second: calledIn(step.swaps) })]
        }
        return [
          ...(step.unique || (inList && (step.base || step.held)) ? [placeOf(step, t)] : []),
          ...(!inList && !step.unique && !step.base ? [heldName(step, t, words) ?? ''] : []),
          ...(step.said ? [t('levelAuthorSays', { text: saidOf(step.said) })] : []),
          ...(step.base && (step.unique || !inList) ? [words.name('bases', step.base)] : []),
          // The author's own words already tell them.
          ...(step.lookFor.length > 0 && !step.said
            ? [t('levelLookFor', { names: step.lookFor.map(text).join(', ') })]
            : [])
        ]
      case 'points':
        return [
          ...(step.isMaybe ? [t('levelPointMaybe')] : []),
          ...(step.take > 0 && step.back > 0
            ? [t(step.back === 1 ? 'levelBackOne' : 'levelBack', { n: step.back })]
            : []),
          ...(step.moves && step.take + step.back > 0
            ? [t(step.moves === 1 ? 'levelMovesTooOne' : 'levelMovesToo', { n: step.moves })]
            : step.moves
              ? [t('levelMovesHow')]
              : []),
          ...(step.toward
            ? [t('levelToward', { names: step.toward.map(pointName).join(', ') })]
            : [])
        ]
      case 'flask':
        return [
          `${words.name('bases', `${step.name} Life Flask`)}, ${words.name('bases', `${step.name} Mana Flask`)}`
        ]
    }
  }
  return {
    text,
    gem,
    act: (id) => (id === ENDGAME_ACT ? t('levelEndgame') : t('levelAct', { n: id })),
    step: (step) => {
      const choice = step.kind === 'bonus' ? step.choice : null
      const picked = choice?.options.find(({ id }) => id === (choice.taken ?? choice.advised))
      return {
        name: inList && step.kind === 'piece' ? piece(step) : nameOf(step, t, text, words),
        small: picked
          ? text(shortOption(picked))
          : step.level === null
            ? null
            : t(levelKeyOf(step), { n: step.level }),
        why: step.why && text(step.why)
      }
    },
    note: (step) => {
      const place = spoiler(step)
      const clue = clueOf(step.id)
      const isBonus = step.kind === 'bonus'
      const target =
        place?.target && clue?.startsWith('boss')
          ? t('levelBossNamed', { name: place.target })
          : place?.target
      const how = place?.how ? text(place.how) : null
      const hasName = Boolean(place?.area || place?.target)
      const more = moreOf(step)
      const isSkillOrPiece = !isBonus && step.kind !== 'ascendancy'
      const level =
        inList || step.level === null || (isSkillOrPiece && more.length > 0 && !isSpread(step))
          ? null
          : t(isBonus ? 'levelInArea' : levelKeyOf(step), { n: step.level })
      const where = hasName
        ? [place?.area, target]
        : place
          ? [how]
          : [clue && t(CLUES[clue]), level]
      const parts = [...more, ...where].filter(
        (one): one is string => typeof one === 'string' && one !== ''
      )
      return {
        text: parts.length > 0 ? parts.join(' · ') : null,
        parts,
        how: hasName && spoilers && how ? how[0]!.toUpperCase() + how.slice(1) : null,
        hides: !inList && !place && isPlaced(step)
      }
    },
    spoiler
  }
}
