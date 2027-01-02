import type { Poe2WishGain } from '../../../../shared/poe2/engine'
import type { PieceVerdict, VerdictWhy } from '../../../../shared/poe2/improve/piece-verdict'
import type { IconName } from '../shell/Icon'
import type { TextKey } from '../i18n/texts'
import { gainWords } from '../shopping/improve-words'
import { OF_ELEMENT } from '../swap/number-looks'
import type { Known } from './found-words'

/** Always a drawing and a word: never told by the colour alone. */
export const VERDICT = {
  good: { icon: 'accept', word: 'wornGood' },
  better: { icon: 'improve', word: 'wornBetter' },
  first: { icon: 'change', word: 'wornFirst' },
  empty: { icon: 'new', word: 'wornEmpty' },
  unseen: { icon: 'copy', word: 'wornUnseen' },
  unmeasured: { icon: 'less', word: 'wornUnmeasured' },
  waiting: { icon: 'dots', word: 'wornWaiting' }
} as const satisfies Record<PieceVerdict, { icon: IconName; word: TextKey }>

/** What one line gives, short, for the steps: "12% dano". */
export const givesWords = (gain: Poe2WishGain, { texts, words, list }: Known): string =>
  gainWords(gain, texts, words, {}, list).short

/** The same said whole, for who reads it under a line: "mais 17% de resistência a dano de fogo". Null
 *  when it is only the number the line already has. */
export function moreWords(
  gain: Poe2WishGain,
  line: string,
  { texts, words, list }: Known
): string | null {
  const { t } = texts
  const { name, value } = gainWords(gain, texts, words, {}, list)
  if (gain.is === 'share') {
    return gain.what === 'effectiveLife'
      ? t('wornSurvives', { n: value })
      : t('wornMore', {
          n: value,
          what: t(gain.minion ? 'wornOfMinions' : 'damageShort').toLowerCase()
        })
  }
  if (gain.is === 'number' && gain.short !== null && gain.short > 0 && gain.by >= gain.short) {
    return t('wornFills', { n: value })
  }
  if (gain.is === 'number' && line.match(/\d+(?:[.,]\d+)?%?/g)?.some((one) => one === value)) {
    return null
  }
  const elements = gain.is === 'number' ? gain.what.flatMap((one) => ofElement(one) ?? []) : []
  return t('wornMore', {
    n: value,
    what:
      elements.length > 0
        ? t('wornOfResistance', { what: list(elements.map((one) => t(one))) })
        : name.toLowerCase()
  })
}

const ofElement = (what: string): TextKey | undefined =>
  (OF_ELEMENT as Partial<Record<string, TextKey>>)[what]

/** One short and true sentence under the verdict. */
export function whyWords(why: VerdictWhy, known: Known): string {
  const { texts, words } = known
  const { t } = texts
  switch (why.is) {
    case 'held':
      return t('wornHeld', { line: words.line(why.by.line) })
    case 'low':
      return t('wornLow', { line: words.line(why.line) })
    case 'weak':
      return t('wornWeak', { line: words.line(why.line) })
    case 'spare':
      return t('wornSpare', { line: words.line(why.line) })
    case 'line':
      return t(why.free === 1 ? 'wornRoom' : 'wornRooms', { n: why.free })
    case 'socket':
      return t(why.free === 1 ? 'wornSocket' : 'wornSockets', { n: why.free })
    case 'quality':
      return t('wornQuality', { n: why.left })
    default:
      return t(PLAIN[why.is])
  }
}

const PLAIN = {
  costs: 'wornCosts',
  full: 'wornFull',
  asked: 'wornAsked',
  unique: 'wornUnique',
  bare: 'wornBare',
  'not-in-build': 'wornNotInBuild',
  copy: 'wornCopy',
  'copy-jewel': 'wornJewelsUnknown',
  looking: 'wornLooking',
  ask: 'wornAsk',
  'without-pieces': 'wornWithoutPieces',
  'without-damage': 'wornWithoutDamage',
  idle: 'wornIdle',
  kind: 'wornKind',
  failed: 'wornFailed',
  stopped: 'wornStopped'
} as const satisfies Partial<Record<VerdictWhy['is'], TextKey>>
