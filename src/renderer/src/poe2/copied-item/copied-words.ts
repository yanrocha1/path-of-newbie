import {
  ITEM_SALES,
  saleOf,
  type CopiedItemCard,
  type CopiedPlace,
  type CopiedResult,
  type ItemSale
} from '../../../../shared/poe2/copied-item'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { IconName } from '../shell/Icon'
import { sayAbout } from './about-words'
import { sayAlone, sayGoal } from './alone-words'
import { isLetGo, mayBeWanted, sayNotForYou, saySale } from './sale-words'
import { shortName } from './short-name'
import { sayUnidentified } from './unidentified-words'

/** `use`, `choose` and `keep` stand out; the rest is said quietly. */
export type CopiedTone = 'use' | 'choose' | 'keep' | 'quiet'

export type CopiedSaid = {
  readonly tone: CopiedTone
  readonly icon: IconName
  readonly answer: string
  readonly text: string
}

type Why = NonNullable<CopiedResult['why']>

const WHY: Readonly<Record<Why, TextKey>> = {
  'other-language': 'copiedEnglishText',
  unidentified: 'copiedUnidentified',
  'not-equipment': 'copiedNotEquipment',
  flask: 'copiedFlask',
  'not-recognised': 'copiedNotRecognised',
  'no-open-socket': 'copiedNoSocket',
  'unknown-place': 'copiedUnknownPlace',
  'not-counted': 'copiedNotCounted',
  'worn-unknown': 'copiedWornUnknown',
  'loses-skill': 'copiedLosesSkill',
  'changes-tree': 'copiedChangesTree',
  'other-weapon': 'copiedOtherBuild',
  'needs-main': 'copiedNeedsMain',
  'wrong-slot': 'copiedOtherBuild',
  'other-set': 'copiedOtherSet',
  // Said with the lines themselves.
  'lines-missed': 'copiedMissed',
  'low-memory': 'copiedLowMemory',
  'engine-disabled': 'copiedNoEngine',
  'engine-error': 'copiedFailed',
  timeout: 'copiedFailed',
  'no-build': 'copiedNoBuild',
  'build-changed': 'copiedFailed',
  cancelled: 'copiedFailed',
  'unsupported-piece': 'copiedFailed',
  'unsupported-skill': 'copiedFailed',
  'character-without-build': 'copiedNoBuildYet',
  'which-build': 'copiedWhichBuild',
  'which-character': 'copiedWhichCharacter'
}

/** Short of level, or told so by the game. Short of an attribute alone, it may still be worn. */
export const cannotUseYet = ({ needs }: CopiedResult): boolean =>
  needs.some(({ is }) => is === 'level' || is === 'game')

const isForYou = ({ answer }: CopiedResult): boolean =>
  answer !== 'not-better' && answer !== 'other-build'

/** What the app says of an item once it was measured. */
export type MeasuredCard = Pick<
  CopiedItemCard,
  'about' | 'price' | 'worth' | 'asksWorth' | 'serves'
> & {
  readonly result: CopiedResult
}

/** Looked for, and nobody sells one: a rare thing is not a worthless one, whatever its modifiers say. */
const withoutLeave = (result: CopiedResult): CopiedResult =>
  result.sale?.answer === 'vendor' ? { ...result, sale: null } : result

export function sayCopied(card: MeasuredCard, texts: Poe2Texts): CopiedSaid {
  const { serves, about, worth } = card
  const result = worth?.is === 'none' ? withoutLeave(card.result) : card.result
  const sale = saleOf({ ...card, missed: result.missed })
  if (about) {
    return withMissed(sayAbout(about, sale, !card.worth, texts), result, sale, texts)
  }
  const said = sayWith(result, sale, texts)
  return serves && isLetGo(result, sale)
    ? { ...said, tone: 'keep', icon: 'download', answer: texts.t('servesKeep') }
    : said
}

/** All that may be said of it, whatever its value turns out to be. */
export const sayAnyCopied = (card: MeasuredCard, texts: Poe2Texts): readonly CopiedSaid[] =>
  [card.result, withoutLeave(card.result)].flatMap((result) =>
    ITEM_SALES.map((sale) =>
      card.about
        ? withMissed(sayAbout(card.about, sale, true, texts), result, sale, texts)
        : sayWith(result, sale, texts)
    )
  )

/** Of what nobody wears, the lines matter more than what it is: beside a value there is only room for them. */
function withMissed(
  said: CopiedSaid,
  result: CopiedResult,
  sale: ItemSale,
  texts: Poe2Texts
): CopiedSaid {
  if (result.missed.length === 0) {
    return said
  }
  const lines = sayMissed(result, texts)
  const isValued = sale === 'sell' || sale === 'may-sell'
  return { ...said, text: isValued ? lines : `${lines}. ${said.text}` }
}

/** What is missing for the swap comes before any answer, but for an item that does not suit. */
function sayWith(result: CopiedResult, sale: ItemSale, texts: Poe2Texts): CopiedSaid {
  const { t } = texts
  const said = sayAnswer(result, sale, texts)
  // Nothing this build wants: having the level would change nothing, and its value says the rest.
  if (result.needs.length === 0 || (!isForYou(result) && sale !== 'unknown')) {
    return said
  }
  if (!isForYou(result) && !mayBeWanted(result)) {
    return cannotUseYet(result) ? said : { ...said, text: `${t('copiedShortText')} ${said.text}` }
  }
  const later = result.answer === 'with-runes' ? t('copiedLater') : said.answer
  const rest = `${later}. ${said.text}`.trim()
  const tone = said.tone === 'quiet' ? 'quiet' : 'keep'
  return cannotUseYet(result)
    ? { tone, icon: 'locked', answer: t('copiedNotYet'), text: rest }
    : { tone, icon: 'alert', answer: t('copiedShort'), text: `${t('copiedShortText')} ${rest}` }
}

const withMore = (said: CopiedSaid, more: string): CopiedSaid => ({
  ...said,
  // What it announces is the list right under it.
  text: said.text.endsWith(':')
    ? `${more} ${said.text}`.trim()
    : `${said.text}${more && !/(^|[.!?])$/.test(said.text) ? '.' : ''} ${more}`.trim()
})

/** Its last sentence apart, when that announces the list under it: whatever else is said comes before
 *  it, so that a colon is always followed by what it promises. */
export function leadOf(text: string): { readonly text: string; readonly lead: string } {
  const lead = /[^.!?]*:$/.exec(text)?.[0] ?? ''
  return { text: text.slice(0, text.length - lead.length).trim(), lead: lead.trim() }
}

const AGAINST = {
  put: 'copiedInPlaceOfMine',
  only: 'copiedAgainstMine'
} as const satisfies Record<string, TextKey>
const AGAINST_BOTH = {
  put: 'copiedInPlaceOfBoth',
  only: 'copiedAgainstBoth'
} as const satisfies Record<string, TextKey>

/** The numbers leave the other hand empty, and say so: a one-handed piece is rarely worn alone. */
const AGAINST_TWO_HANDED = {
  put: 'copiedInPlaceOfTwoHanded',
  only: 'copiedAgainstTwoHanded'
} as const satisfies Record<string, TextKey>

/** Which piece of the person it was compared with. `put` when it may take that place. */
function sayAgainst(
  { against, place }: Pick<CopiedResult, 'against' | 'place'>,
  { t }: Poe2Texts,
  as: 'put' | 'only' = 'only'
): string {
  if (!against || !place?.out) {
    return ''
  }
  const name = shortName(place.out)
  const other = place.outToo && shortName(place.outToo)
  if (place.emptyHand) {
    const said = other
      ? t(as === 'put' ? 'copiedInPlaceOfPair' : 'copiedAgainstPair', { name, other })
      : t(AGAINST_TWO_HANDED[as], { name })
    // First, for a small card cuts the end.
    return `${t('copiedEmptyHand')} ${said}`
  }
  return other ? t(AGAINST_BOTH[as], { name, other }) : t(AGAINST[as], { name })
}

const setOf = ({ slot }: CopiedPlace): number => (slot.endsWith('Swap') ? 2 : 1)

/** Which weapon set the numbers are of, when it is not the one people mean or there are two. */
export function saySet({ place, also }: CopiedResult, { t }: Poe2Texts): string {
  if (!place || (place.skill === null && !also)) {
    return ''
  }
  const set = setOf(place)
  return place.skill ? t('copiedSetSkill', { set, skill: place.skill }) : t('copiedSet', { set })
}

type Also = NonNullable<CopiedResult['also']>

/** The same item in the other weapon set: how it serves there, and with which skill. */
export function sayAlso(also: Also, texts: Poe2Texts): { title: string; text: string } {
  const { t } = texts
  const { answer, place } = also
  const where = place.out ? sayAgainst(also, texts, 'put') : t('copiedInEmpty')
  const skill = place.skill ? t('copiedAlsoSkill', { skill: place.skill }) : ''
  return {
    title: t(answer === 'trade-off' ? 'copiedAlsoChoice' : 'copiedAlso', { set: setOf(place) }),
    text: `${where} ${skill}`.trim()
  }
}

const MOST_MISSED = 3
const LONGEST_MISSED = 120

/** Said with the answer, and not as a note under it. */
const isMissedInAnswer = ({ why }: CopiedResult): boolean =>
  why === 'lines-missed' || why === 'not-equipment'

/** How many lines were not understood, and which. */
function sayMissed(result: CopiedResult, { t }: Poe2Texts): string {
  const { missed } = result
  const shown = missed
    .slice(0, MOST_MISSED)
    .map((line) => `“${line.length > LONGEST_MISSED ? `${line.slice(0, LONGEST_MISSED)}…` : line}”`)
    .join('; ')
  const more = missed.length - MOST_MISSED
  const list = more > 0 ? t('copiedMissedMore', { list: shown, n: more }) : shown
  const matters = isMissedInAnswer(result)
  return missed.length === 1
    ? t(matters ? 'copiedOneMissed' : 'copiedOneMissedToo', { list })
    : t(matters ? 'copiedMissed' : 'copiedMissedToo', { n: missed.length, list })
}

function sayAnswer(result: CopiedResult, sale: ItemSale, texts: Poe2Texts): CopiedSaid {
  const { t } = texts
  const { place, why } = result
  const set = saySet(result, texts)
  const put = place && !place.out ? t('copiedInEmpty') : sayAgainst(result, texts, 'put')
  const where = `${put} ${set}`.trim()
  switch (result.answer) {
    case 'alone':
      return result.alone
        ? sayAlone(result.alone, texts)
        : { tone: 'quiet', icon: 'alert', answer: t('copiedCannotTell'), text: '' }
    case 'better':
      return { tone: 'use', icon: 'accept', answer: t('copiedBetter'), text: where }
    case 'with-runes':
      return {
        tone: 'use',
        icon: 'accept',
        answer: t('copiedRunes'),
        text: `${t('copiedRunesText', { list: result.withRunes.join(', ') })} ${where}`
      }
    case 'better-later':
      return { tone: 'keep', icon: 'download', answer: t('copiedLater'), text: where }
    case 'trade-off':
      return { tone: 'choose', icon: 'overview', answer: t('copiedChoice'), text: where }
    case 'same':
      return { tone: 'quiet', icon: 'accept', answer: t('copiedSame'), text: '' }
    case 'not-better':
    case 'other-build':
      return withMore(
        sayNotForYou(result, sale, texts),
        `${sayAgainst(result, texts)} ${set}`.trim()
      )
    case 'cannot-tell':
      if (why === 'unidentified') {
        return sayUnidentified(result, texts)
      }
      // Nobody wears it, so its value is the whole answer.
      if (why === 'not-equipment' && (sale === 'sell' || sale === 'may-sell')) {
        return { ...saySale(sale, texts), text: '' }
      }
      if (why === 'not-equipment' && sale === 'leave') {
        return { tone: 'quiet', icon: 'shop', answer: t('copiedWorthLittle'), text: '' }
      }
      return {
        tone: 'quiet',
        icon: 'alert',
        answer: t(why === 'other-language' ? 'copiedEnglish' : 'copiedCannotTell'),
        text:
          why === 'lines-missed'
            ? sayMissed(result, texts)
            : why === 'worn-unknown'
              ? t(WHY[why], { name: shortName(result.wornUnknown ?? '') })
              : `${why ? t(WHY[why]) : ''} ${sayAgainst(result, texts)} ${set}`.trim()
      }
    case 'not-measured':
      return {
        tone: 'quiet',
        icon: 'alert',
        answer: t('copiedNotMeasured'),
        text: why ? t(WHY[why]) : ''
      }
  }
}

/** While it is measured. */
export const sayLooking = ({ soon }: Pick<CopiedItemCard, 'soon'>, { t }: Poe2Texts): string =>
  soon ? t('copiedComparing', { name: shortName(soon.against) }) : t('copiedLooking')

export const sayMoreWorse = (many: number, { t }: Poe2Texts): string | null =>
  many === 0 ? null : many === 1 ? t('copiedOneMoreWorse') : t('copiedMoreWorse', { n: many })

/** What has to be known before trusting the answer; never more than what applies. */
export function copiedNotes(card: MeasuredCard, texts: Poe2Texts): string[] {
  const { t } = texts
  const { result } = card
  const { unread } = result
  const mayBeWorth = mayBeWanted(result) && saleOf(card) === 'unknown'
  return [
    result.alone ? sayGoal(result.alone, texts) : '',
    result.answer === 'cannot-tell' && mayBeWorth ? t('copiedMayBeWorth') : '',
    result.missed.length > 0 && !isMissedInAnswer(result) ? sayMissed(result, texts) : '',
    unread ? t('copiedUnread', { line: unread }) : result.unsure ? t('copiedUnsure') : '',
    result.again.length > 0 ? t('copiedAgain', { list: result.again.join(', ') }) : '',
    result.rewardsMayCover ? t('copiedRewards') : '',
    result.endPenalty ? t('copiedEndPenalty') : '',
    result.lent ? t('copiedLent') : ''
  ].filter(Boolean)
}
