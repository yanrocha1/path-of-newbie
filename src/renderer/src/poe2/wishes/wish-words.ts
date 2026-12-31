import {
  rewardsMayCover,
  type UncountedRewards
} from '../../../../shared/poe2/build/campaign-rewards'
import type { Poe2WishGain } from '../../../../shared/poe2/engine'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2Texts, TextKey } from '../i18n/use-text'
import type { IconName } from '../shell/Icon'
import { NUMBER_LOOKS, OF_ELEMENT } from '../swap/number-looks'

const LACKS = {
  str: ['strength', 'strength'],
  dex: ['dexterity', 'dexterity'],
  int: ['intelligence', 'intelligence'],
  spirit: ['swapSpirit', 'spirit']
} as const satisfies Record<string, readonly [TextKey, IconName]>

const RESISTS = ['fire', 'cold', 'lightning', 'chaos'] as const
type Resist = (typeof RESISTS)[number]
const isResist = (what: string): what is Resist => RESISTS.includes(what as Resist)

export type WishWords = { readonly icon: IconName; readonly text: string }

/** The engine's number in a few words. `list` joins names in the language of the app. */
export function wishWords(
  gain: Poe2WishGain,
  { t, n }: Pick<Poe2Texts, 't' | 'n'>,
  list: (names: readonly string[]) => string,
  uncounted: UncountedRewards,
  /** Measured on the person's own piece, and not on the build's. */
  isOwn: boolean,
  words: Pick<GameWords, 'name'>
): WishWords {
  /** Never more than was measured, and never a zero for something that was. */
  const written = (value: number): string => n(value, Math.abs(value) < 10 ? 1 : 0)
  const lack = (
    what: string,
    {
      by,
      missing,
      unit = '',
      maybe
    }: { by: number; missing: number; unit?: string; maybe: boolean }
  ): string => {
    const whole = by >= missing
    const key: TextKey = whole
      ? maybe
        ? 'wishWholeMaybe'
        : 'wishWhole'
      : maybe
        ? 'wishPartMaybe'
        : 'wishPart'
    return t(key, {
      what,
      n: `${written(by)}${unit}`,
      missing: `${written(missing)}${unit}`,
      whose: t(isOwn ? 'wishYours' : 'wishBuilds')
    })
  }
  if (gain.is === 'mend') {
    const { what, missing, left } = gain
    const [name, icon] = LACKS[what]
    const maybe = rewardsMayCover(uncounted, what, missing)
    return { icon, text: lack(t(name), { by: missing - left, missing, maybe }) }
  }
  if (gain.is === 'share') {
    const isLife = gain.what === 'effectiveLife'
    if (!isLife && gain.skill) {
      const skill = words.name('gems', gain.skill)
      return { icon: 'damage', text: t('wishSkillDamage', { n: written(gain.by * 100), skill }) }
    }
    const key = isLife ? 'wishEffectiveLife' : gain.minion ? 'wishMinionDamage' : 'wishDamage'
    return { icon: isLife ? 'life' : 'damage', text: t(key, { n: written(gain.by * 100) }) }
  }
  const [first] = gain.what
  const [name, icon] = NUMBER_LOOKS[first]
  const resists = gain.what.filter(isResist)
  if (resists.length === 0) {
    const by = first === 'moveSpeed' ? `${written(gain.by * 100)}%` : written(gain.by)
    return { icon, text: t('wishNumber', { n: by, what: t(name).toLowerCase() }) }
  }
  const { by, short } = gain
  if (short !== null) {
    const maybe = resists[0] !== 'chaos' && rewardsMayCover(uncounted, resists[0]!, short)
    return {
      icon,
      text: lack(t(NUMBER_LOOKS[resists[0]!][0]).toLowerCase(), {
        by,
        missing: short,
        unit: '%',
        maybe
      })
    }
  }
  const what = list(resists.map((one) => t(OF_ELEMENT[one])))
  return { icon, text: t('wishResistance', { n: `${written(by)}%`, what }) }
}
