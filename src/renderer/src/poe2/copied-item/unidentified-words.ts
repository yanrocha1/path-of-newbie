import type { CopiedResult } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import type { CopiedSaid } from './copied-words'

/** What one not identified yet already tells, in one line. */
function sayKnown({ known }: CopiedResult, { t }: Poe2Texts): string {
  if (!known) {
    return ''
  }
  const { itemLevel, asks, has, suits } = known
  return [
    itemLevel === null ? '' : t('copiedItemLevel', { n: itemLevel }),
    asks === null
      ? ''
      : has === null
        ? t('copiedAsks', { asks })
        : t(asks <= has ? 'copiedAsksEnough' : 'copiedAsksShort', { asks, has }),
    suits === null ? '' : t(suits ? 'copiedSuits' : 'copiedSuitsNot')
  ]
    .filter(Boolean)
    .join(' ')
}

/** The one thing to do, after what is already known. */
export const sayUnidentified = (result: CopiedResult, texts: Poe2Texts): CopiedSaid => ({
  tone: 'quiet',
  icon: 'alert',
  answer: texts.t('copiedIdentify'),
  text: `${sayKnown(result, texts)} ${texts.t('copiedUnidentified')}`.trim()
})
