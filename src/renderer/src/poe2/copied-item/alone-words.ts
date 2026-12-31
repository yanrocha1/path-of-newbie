import type { CopiedAlone } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { SLOT_WORDS } from '../live/slot-words'
import type { CopiedSaid } from './copied-words'
import { GIVES } from './reason-words'
import { shortName } from './short-name'

const MEETS = {
  all: { tone: 'use', icon: 'target', answer: 'aloneAll' },
  some: { tone: 'choose', icon: 'target', answer: 'aloneSome' },
  little: { tone: 'quiet', icon: 'target', answer: 'aloneLittle' },
  none: { tone: 'quiet', icon: 'target', answer: 'aloneNone' }
} as const satisfies Record<
  NonNullable<CopiedAlone['meets']>,
  Pick<CopiedSaid, 'tone' | 'icon'> & { answer: TextKey }
>

/** "What it gives", and how many lines there was no room for. */
export const sayGives = (more: number | undefined, { t }: Pick<Poe2Texts, 't'>): string =>
  more ? `${t('aloneGives')} ${sayMoreLines(more, { t })}` : t('aloneGives')

export const sayMoreLines = (more: number, { t }: Pick<Poe2Texts, 't'>): string =>
  more === 1 ? t('aloneOneMore') : t('aloneMore', { n: more })

/** Nothing of the person to compare it with: what the build asks there is only where they are going. */
export function sayAlone({ slot, why, meets, more }: CopiedAlone, { t }: Poe2Texts): CopiedSaid {
  const { tone, icon, answer } = meets
    ? MEETS[meets]
    : ({ tone: 'quiet', icon: 'note', answer: null } as const)
  const unknown =
    why === 'jewel' || !slot
      ? t('aloneJewel')
      : why === 'hands'
        ? t('aloneHands')
        : t('aloneUnknown', { place: t(SLOT_WORDS[slot]) })
  return {
    tone,
    icon,
    answer: answer ? t(answer) : sayGives(more, { t }),
    text: [
      unknown,
      meets === 'none' || meets === 'little' ? t('aloneForNow') : '',
      // The answer has no room for them.
      answer && more ? sayMoreLines(more, { t }) : ''
    ]
      .filter(Boolean)
      .join(' ')
  }
}

const MOST_LACKED = 3

/** What the build ends with there, and what of it this one leaves out. */
export function sayGoal({ goal, lacks }: CopiedAlone, { t }: Poe2Texts): string {
  if (!goal) {
    return ''
  }
  const said = t('aloneGoal', { name: shortName(goal) })
  const list = lacks.slice(0, MOST_LACKED).map((what) => t(GIVES[what][0]))
  return list.length > 0 ? `${said} ${t('aloneLacks', { list: list.join(', ') })}` : said
}
