import type { PriceCurrency } from '../../../../shared/poe2/prices'
import {
  lacksOf,
  RESISTANCES,
  type Lack,
  type Need,
  type ShoppingList,
  type ShoppingPiece,
  type ShopPlace
} from '../../../../shared/poe2/shopping'
import { SLOT_WORDS } from '../live/slot-words'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const CURRENCY: Record<PriceCurrency, string> = {
  chaos: 'Chaos',
  exalted: 'Exalted',
  divine: 'Divine'
}
const NEED_WORDS = {
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  strength: 'strength',
  dexterity: 'dexterity',
  intelligence: 'intelligence',
  spirit: 'tipSpirit'
} as const satisfies Record<Need, TextKey>
/** "12% de elétrico" is nothing anybody says. */
const IN_SENTENCE = {
  ...NEED_WORDS,
  fire: 'swapFire',
  cold: 'swapCold',
  lightning: 'swapLightning'
} as const satisfies Record<Need, TextKey>

export const sayPlace = (place: ShopPlace, { t }: Poe2Texts): string => t(SLOT_WORDS[place])
export const sayNeed = (need: Need, { t }: Poe2Texts): string => t(NEED_WORDS[need])

export const sayMoney = (amount: number, currency: string, { n }: Poe2Texts): string =>
  `${n(amount, 1)} ${Object.hasOwn(CURRENCY, currency) ? CURRENCY[currency as PriceCurrency] : currency}`

export const joined = (words: readonly string[], { t }: Poe2Texts): string =>
  words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')}${t('shopAnd')}${words.at(-1)}`

/** Resistances are a percentage; attributes and Spirit are not. */
export const sayAmount = (need: Need, amount: number): string =>
  RESISTANCES.some((one) => one === need) ? `${amount}%` : `${amount}`

const sayLacks = (lacks: readonly Lack[], texts: Poe2Texts): string =>
  joined(
    lacks.map(({ need, by }) =>
      texts.t('shopNeedOf', {
        n: sayAmount(need, by),
        what: texts.t(IN_SENTENCE[need]).toLowerCase()
      })
    ),
    texts
  )

/** What the last piece bought or sold changed for the others, in one line. */
export function sayNews({ news, balance }: ShoppingList, texts: Poe2Texts): string | null {
  if (!news) {
    return null
  }
  const { t } = texts
  const place = sayPlace(news.place, texts)
  const lacks = balance ? lacksOf(balance) : []
  return [
    t(news.is === 'bought' ? 'shopNewsBought' : 'shopNewsGone', { place }),
    ...(balance === null
      ? []
      : [
          lacks.length > 0
            ? t('shopNewsLacks', { what: sayLacks(lacks, texts) })
            : t('shopNewsCloses')
        ])
  ].join(' ')
}

export function sayStatus(
  { status, spares, most, paid }: ShoppingPiece,
  currency: string,
  texts: Poe2Texts
): string {
  const { t } = texts
  switch (status) {
    case 'planned':
      return t('shopStatusPlanned', { price: sayMoney(most, currency, texts) })
    case 'bought':
      return `${t('shopStatusBought')} · ${sayMoney(paid, currency, texts)}`
    case 'gone':
      return t('shopStatusGone')
    case 'waiting':
      return spares === null
        ? t('shopStatusWaiting')
        : spares === 0
          ? t('shopNoSpares')
          : t(spares === 1 ? 'shopSpareOne' : 'shopSpares', { n: spares })
  }
}
