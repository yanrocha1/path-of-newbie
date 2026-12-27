import type { CopiedItemCard, CopiedKept } from '../../../../shared/poe2/copied-item'
import { artName } from '../art/class-art'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { placeWord } from '../live/slot-words'
import { sayMoreLines } from './alone-words'
import { sayCopied, type CopiedSaid } from './copied-words'
import { shortName } from './short-name'

const NOT_KEPT = {
  'which-character': 'keptWhichCharacter',
  'no-place': 'keptNoPlace',
  'which-socket': 'keptWhichSocket',
  'no-socket': 'keptNoSocket',
  unidentified: 'keptUnidentified',
  failed: 'keptFailed'
} as const satisfies Record<Extract<CopiedKept, { is: 'not-kept' }>['why'], TextKey>

/** The answer of the card: where the item was just kept comes before what is thought of it. */
export function sayCard(card: CopiedItemCard, texts: Poe2Texts): CopiedSaid | null {
  const { t } = texts
  const { result, kept } = card
  if (kept?.is !== 'kept') {
    return result && sayCopied({ ...card, result }, texts)
  }
  // Its title no longer has room for them.
  const more = result?.alone?.more
  const out = kept.instead.map(shortName).join(', ')
  const { of } = kept
  const place = t(placeWord(kept.slot))
  const level = of && of.level !== null ? `, ${t('level', { n: of.level }).toLowerCase()}` : ''
  return {
    tone: 'use',
    icon: 'accept',
    answer: of
      ? t('keptInOf', { who: `${artName(of.className)}${level}`, place })
      : t('keptIn', { place }),
    text: [
      kept.already ? t('keptAlready') : out ? t('keptInstead', { name: out }) : '',
      more ? sayMoreLines(more, texts) : ''
    ]
      .filter(Boolean)
      .join(' ')
  }
}

/** Copying it twice kept nothing, or could have. */
export function sayGesture(
  { result, kept, teach }: CopiedItemCard,
  { t }: Poe2Texts
): { readonly is: 'not-kept' | 'teach'; readonly text: string } | null {
  if (kept) {
    return kept.is === 'not-kept' ? { is: 'not-kept', text: t(NOT_KEPT[kept.why]) } : null
  }
  return teach && result && result.answer !== 'same' ? { is: 'teach', text: t('keptTeach') } : null
}
