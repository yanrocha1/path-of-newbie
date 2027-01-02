import type { Poe2WishGain } from '../../../../shared/poe2/engine'
import type { PieceVerdict, VerdictWhy } from '../../../../shared/poe2/improve/piece-verdict'
import type { IconName } from '../shell/Icon'
import type { TextKey } from '../i18n/texts'
import { gainWords } from '../shopping/improve-words'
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

const PERCENT = new Set<string>(['fire', 'cold', 'lightning', 'chaos'])

/** What one line gives: "12% dano". */
export const givesWords = (gain: Poe2WishGain, { texts, words, list }: Known): string =>
  gainWords(gain, texts, words, {}, list).short.replace(/^\S+/, (n) =>
    gain.is === 'number' && !n.endsWith('%') && PERCENT.has(gain.what[0] ?? '') ? `${n}%` : n
  )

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
  failed: 'wornFailed'
} as const satisfies Partial<Record<VerdictWhy['is'], TextKey>>
