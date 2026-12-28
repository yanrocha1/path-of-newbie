import { officialGem } from '../../../../shared/poe2/build/game-names'
import type {
  CopiedAbout,
  CopiedGemPlace,
  CopiedHead,
  ItemSale,
  ItemType
} from '../../../../shared/poe2/copied-item'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { IconName } from '../shell/Icon'
import type { CopiedSaid } from './copied-words'
import { saySale } from './sale-words'

/** `does`: in the app's own words, for when the text of the item does not say it. */
const TYPES: Readonly<
  Record<ItemType, { readonly icon: IconName; readonly name: TextKey; readonly does: TextKey }>
> = {
  tablet: { icon: 'atlas', name: 'aboutTablet', does: 'aboutTabletDoes' },
  waystone: { icon: 'atlas', name: 'aboutWaystone', does: 'aboutWaystoneDoes' },
  coin: { icon: 'shop', name: 'aboutCoin', does: 'aboutCoinDoes' },
  currency: { icon: 'shop', name: 'aboutCurrency', does: 'aboutCurrencyDoes' },
  essence: { icon: 'manaFlask', name: 'aboutEssence', does: 'aboutEssenceDoes' },
  rune: { icon: 'assorted', name: 'aboutRune', does: 'aboutRuneDoes' },
  socketed: { icon: 'assorted', name: 'aboutSocketed', does: 'aboutSocketedDoes' },
  omen: { icon: 'book', name: 'aboutOmen', does: 'aboutOmenDoes' },
  fragment: { icon: 'atlas', name: 'aboutFragment', does: 'aboutFragmentDoes' },
  breachstone: { icon: 'atlas', name: 'aboutBreachstone', does: 'aboutBreachstoneDoes' },
  logbook: { icon: 'book', name: 'aboutLogbook', does: 'aboutLogbookDoes' },
  entry: { icon: 'locked', name: 'aboutEntry', does: 'aboutEntryDoes' },
  relic: { icon: 'flag', name: 'aboutRelic', does: 'aboutRelicDoes' },
  gem: { icon: 'gems', name: 'aboutGem', does: 'aboutGemDoes' },
  support: { icon: 'gems', name: 'aboutSupport', does: 'aboutSupportDoes' },
  uncut: { icon: 'gems', name: 'aboutUncut', does: 'aboutUncutDoes' },
  quest: { icon: 'flag', name: 'aboutQuest', does: 'aboutQuestDoes' },
  other: { icon: 'build', name: 'aboutOther', does: 'aboutOtherDoes' },
  unknown: { icon: 'find', name: 'aboutUnknown', does: 'aboutUnknownDoes' }
}

/** For where the game has no picture of it. */
export const aboutIcon = ({ type }: CopiedAbout): IconName => TYPES[type].icon

export const sayType = ({ type }: CopiedAbout, { t }: Poe2Texts): string => t(TYPES[type].name)

const GEM = {
  own: 'aboutGemOwn',
  in: 'aboutGemIn',
  later: 'aboutGemLater',
  none: 'aboutGemNone'
} as const satisfies Record<CopiedGemPlace['is'], TextKey>

/** Whether the gem is in the person's build, and with which skill; empty for anything else. */
export const sayGemPlace = ({ gem }: CopiedAbout, { t }: Poe2Texts): string =>
  gem ? t(GEM[gem.is], { skills: gem.skills.join(', ') }) : ''

/** Each tier has a drawing of its own. */
const TIER = /\((?:Tier|Nível) (\d{1,2})\)/

/** The game's own picture, where it has one. */
export function aboutPicture(
  { type }: CopiedAbout,
  { name, base, rarity }: CopiedHead
): PictureKey | null {
  if (type === 'gem' || type === 'support') {
    const gem = officialGem(name ?? '')
    return gem ? `gem:${gem}` : null
  }
  if (type === 'waystone') {
    const tier = TIER.exec(base ?? name ?? '')?.[1]
    return tier ? `stack:Waystone (Tier ${tier})` : null
  }
  return name && rarity !== 'unique' && type !== 'tablet' ? `stack:${base ?? name}` : null
}

/** Two lines of the narrowest card. What does not fit is cut, and that must never be the value. */
const ROOM = 90

const ends = (line: string): string => (/[.!…]$/.test(line) ? line : `${line}.`)

/** What nobody wears: what it is and what it does. Only a known value says whether to sell it.
 *  `isSilent`: nothing else on the card says why there is no value. */
export function sayAbout(
  about: CopiedAbout,
  sale: ItemSale,
  isSilent: boolean,
  texts: Poe2Texts
): CopiedSaid {
  const { t } = texts
  const { icon, does } = TYPES[about.type]
  const type = sayType(about, texts)
  const place = sayGemPlace(about, texts)
  const line = ends(about.line ?? t(does))
  const what = `${place} ${line}`.trim()
  // What pays for the rest is not for sale, and what belongs to the character cannot be.
  const isSold = about.type !== 'coin' && !about.bound
  if (isSold && (sale === 'sell' || sale === 'may-sell')) {
    return { ...saySale(sale, texts), text: `${type}. ${what}` }
  }
  if (isSold && sale === 'leave') {
    return {
      tone: 'quiet',
      icon: 'shop',
      answer: t('copiedWorthLittle'),
      text: `${type}. ${what}`
    }
  }
  const more = about.bound
    ? t('aboutBound')
    : about.unidentified
      ? t('aboutIdentify')
      : isSold && sale === 'unknown' && isSilent
        ? t('aboutNoValue')
        : ''
  const text = `${what} ${more}`.trim()
  return {
    tone: 'quiet',
    icon,
    answer: type,
    text: more && text.length > ROOM ? `${place} ${more} ${line}`.trim() : text
  }
}
