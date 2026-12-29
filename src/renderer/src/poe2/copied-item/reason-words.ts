import { hasNumber, type CopiedReason, type GivenId } from '../../../../shared/poe2/copied-item'
import { ENGLISH_WORDS, type GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { IconName } from '../shell/Icon'
import { NUMBER_LOOKS, writtenChange } from '../swap/number-looks'

const LACKS = {
  str: ['swapStr', 'strength'],
  dex: ['swapDex', 'dexterity'],
  int: ['swapInt', 'intelligence'],
  spirit: ['swapSpirit', 'spirit']
} as const satisfies Record<string, readonly [TextKey, IconName]>

/** Its words and its icon, as what an item gives. */
export const GIVES: Readonly<Record<GivenId, readonly [TextKey, IconName]>> = {
  life: NUMBER_LOOKS.life,
  shield: NUMBER_LOOKS.shield,
  armour: ['armour', 'shield'],
  evasion: ['evasion', 'speed'],
  fire: NUMBER_LOOKS.fire,
  cold: NUMBER_LOOKS.cold,
  lightning: NUMBER_LOOKS.lightning,
  chaos: NUMBER_LOOKS.chaos,
  spirit: NUMBER_LOOKS.spirit,
  moveSpeed: NUMBER_LOOKS.moveSpeed,
  damage: ['damageShort', 'damage'],
  skillLevel: ['givesSkillLevel', 'damage'],
  attackSpeed: ['givesAttackSpeed', 'speed'],
  castSpeed: ['givesCastSpeed', 'speed'],
  critical: ['givesCritical', 'damage'],
  mana: NUMBER_LOOKS.mana,
  str: LACKS.str,
  dex: LACKS.dex,
  int: LACKS.int
}

export type SaidReason = {
  readonly icon: IconName
  readonly label: string
  readonly before: string | null
  readonly after: string | null
  readonly change: 'gain' | 'loss' | null
}

/** One kept by an older version of the app may be only a name: it is not said. */
const isSaid = (reason: CopiedReason): boolean => reason.is !== 'gives' || hasNumber(reason)

type ReasonWords = Pick<GameWords, 'name' | 'line'>

export const sayReasons = (
  reasons: readonly CopiedReason[],
  texts: Poe2Texts,
  words: ReasonWords = ENGLISH_WORDS
): readonly SaidReason[] => reasons.filter(isSaid).map((one) => sayReason(one, texts, words))

type NumberReason = Extract<CopiedReason, { is: 'number' }>

/** A damage says of which skill it is, or that it adds up several. */
function labelOf(
  { what, minion, skill }: NumberReason,
  { t }: Poe2Texts,
  words: ReasonWords
): string {
  if (skill) {
    return t(minion ? 'numbersSkillMinion' : 'numbersSkill', { skill: words.name('gems', skill) })
  }
  const label = t(skill === null ? 'numbersTotal' : NUMBER_LOOKS[what][0])
  return minion ? t('swapOfMinion', { what: label }) : label
}

function sayReason(reason: CopiedReason, texts: Poe2Texts, words: ReasonWords): SaidReason {
  const { t, n } = texts
  switch (reason.is) {
    case 'number': {
      const [, icon] = NUMBER_LOOKS[reason.what]
      const written = writtenChange(reason, texts)
      return {
        icon,
        label: labelOf(reason, texts, words),
        before: written?.before ?? null,
        after: written?.after ?? null,
        change: reason.better ? 'gain' : 'loss'
      }
    }
    case 'lack': {
      const [label, icon] = LACKS[reason.what]
      return {
        icon,
        label: t('copiedLack', { n: n(reason.missing), what: t(label) }),
        before: null,
        after: null,
        change: 'loss'
      }
    }
    case 'mend': {
      const [label, icon] = LACKS[reason.what]
      const { missing, left } = reason
      const what = t(label)
      return {
        icon,
        label:
          left === 0
            ? t('copiedMends', { n: n(missing), what })
            : t('copiedMendsPart', { n: n(left), what }),
        before: null,
        after: null,
        change: 'gain'
      }
    }
    case 'level':
      return {
        icon: 'locked',
        label: t('copiedLevel', { asks: reason.asks }),
        before: null,
        after: reason.has === null ? null : t('copiedLevelHas', { has: reason.has }),
        change: null
      }
    case 'game':
      return {
        icon: 'locked',
        label: t('copiedGameSays'),
        before: null,
        after: null,
        change: null
      }
    case 'gives': {
      const { what, amount, percent, wanted, goal, written = [] } = reason
      const [label, icon] = GIVES[what]
      const unit = percent ? '%' : ''
      const given =
        amount === null
          ? written
              .map(({ from, to, ...one }) => {
                const range = to === null ? n(from) : t('givesRange', { from: n(from), to: n(to) })
                return `+${range}${one.percent ? '%' : ''}`
              })
              .join(', ')
          : `+${n(amount)}${unit}`
      return {
        icon,
        label: t(label),
        before: null,
        after: goal !== null ? t('givesOfGoal', { given, goal: `${n(goal)}${unit}` }) : given,
        change: wanted ? 'gain' : null
      }
    }
    case 'mod':
      return {
        icon: reason.plain ? 'list' : 'accept',
        label: words.line(reason.line),
        before: null,
        after: null,
        change: null
      }
  }
}
