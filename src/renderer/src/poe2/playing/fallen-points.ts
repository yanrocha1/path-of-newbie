import type { OwnNumbers, OwnPieces, OwnSlot } from '../../../../shared/poe2/live'
import type { CheckNotice } from '../check-up/check-notice'
import type { Poe2Texts } from '../i18n/texts'
import type { IconName } from '../shell/Icon'
import { OF_ELEMENT } from '../swap/number-looks'

/** What makes the character easy to kill, by the engine's numbers. */
export type WeakPoint = Pick<CheckNotice, 'key' | 'title' | 'why'> & { readonly icon: IconName }

export type Measured = Extract<OwnNumbers, { status: 'calculated' }>
/** What the build has at a level, by the same engine. */
export type Aim = {
  readonly level: number | null
  readonly life: number | null
  readonly shield: number | null
}

/** More would be a list to read, right after dying. */
export const MOST_WEAK_POINTS = 2

/** The places everybody fills. One the app does not know counts as empty, and would look weak. */
const DRESSED: readonly OwnSlot[] = [
  'Helmet',
  'Body Armour',
  'Gloves',
  'Boots',
  'Belt',
  'Amulet',
  'Ring 1',
  'Ring 2'
]

export const isAllKnown = ({ unread }: Measured, { worn }: OwnPieces): boolean =>
  DRESSED.every((slot) => worn.some((piece) => piece.slot === slot) && !unread.includes(slot))

/** The build and the person have to be about as far for one to tell anything of the other. */
const LEVELS_APART = 3
/** Of the life the build has there. */
const LOW_LIFE = 0.75
const ELEMENTS = ['fire', 'cold', 'lightning'] as const

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

function resistances({ t, n }: Poe2Texts, { stats, progress }: Measured): readonly WeakPoint[] {
  // Nobody is at the limit during the campaign: there, only below zero is a hole.
  const isEnd = progress === 'end'
  const low = ELEMENTS.flatMap((element) => {
    const { value, max } = stats.resistances[element]
    const now = value === null ? null : Math.round(value)
    return now === null || max === null || now >= (isEnd ? max : 0) ? [] : [{ element, now, max }]
  })
  const [first, second] = low
  if (!first) {
    return []
  }
  const what = t(OF_ELEMENT[first.element])
  return [
    {
      key: 'resistances',
      icon: first.element,
      title: second
        ? t(isEnd ? 'fallenResistances' : 'fallenResistancesBelow')
        : capital(t(isEnd ? 'fallenResistance' : 'fallenResistanceBelow', { what })),
      why: low
        .map(({ element, now, max }) =>
          t('checkResistanceOne', { what: t(element), now: n(now), cap: n(max) })
        )
        .join(', ')
    }
  ]
}

function life({ t, n }: Poe2Texts, { stats }: Measured, level: number, aim: Aim | null) {
  const { life: now, energyShield } = stats.resources
  if (!aim?.life || aim.level === null || now === null) {
    return []
  }
  const isNear = Math.abs(aim.level - level) <= LEVELS_APART
  // Who lives by the energy shield has little life on purpose.
  const isLow =
    now < aim.life * LOW_LIFE &&
    now + (energyShield ?? 0) < (aim.life + (aim.shield ?? 0)) * LOW_LIFE
  return isNear && isLow
    ? [
        {
          key: 'life',
          icon: 'life',
          title: t('fallenLife', { n: level }),
          why: t('fallenLifeWhy', { now: n(Math.round(now)), aim: n(Math.round(aim.life)) })
        } as const
      ]
    : []
}

function chaos({ t, n }: Poe2Texts, { stats }: Measured): readonly WeakPoint[] {
  const { value } = stats.resistances.chaos
  return !stats.chaosImmune && value !== null && Math.round(value) < 0
    ? [
        {
          key: 'chaos',
          icon: 'chaos',
          title: t('fallenChaos', { now: n(Math.round(value)) }),
          why: t('checkChaosBelowWhy')
        }
      ]
    : []
}

/** Of the person as they are, with the pieces they wear: the check-up's own words are of the build. */
export const ownWeakPoints = (
  texts: Poe2Texts,
  measured: Measured,
  level: number,
  aim: Aim | null
): readonly WeakPoint[] =>
  [
    ...resistances(texts, measured),
    ...life(texts, measured, level, aim),
    ...chaos(texts, measured)
  ].slice(0, MOST_WEAK_POINTS)

/** Of what the check-up finds, only this keeps somebody alive. */
const PROTECTS = ['resistances', 'slots', 'chaos', 'freeze', 'charms']

/** Of the build they follow, in the check-up's own order. */
export const buildWeakPoints = (notices: readonly CheckNotice[]): readonly WeakPoint[] =>
  notices
    // Resistances "to raise little by little" are as they should be at that level.
    .filter(
      ({ key, basis }) => PROTECTS.includes(key) && !(key === 'resistances' && basis === 'advice')
    )
    .slice(0, MOST_WEAK_POINTS)
    .map(({ key, icon, title, why }) => ({ key, icon, title, why }))
