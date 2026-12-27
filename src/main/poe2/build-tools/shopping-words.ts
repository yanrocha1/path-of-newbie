import { plainName } from '../../../shared/poe2/build-tools'
import { saidLevel, type Poe2Build } from '../../../shared/poe2/build'
import type { ItemPrice } from '../../../shared/poe2/prices'
import {
  blockFor,
  blockStarts,
  isDone,
  isSetBegun,
  lacksOf,
  leftOf,
  money,
  openOfSet,
  overBudget,
  piecesOfBlock,
  SHOP_PLACES,
  spentOf,
  USUAL_INTERVAL,
  type Lack,
  type ShoppingList,
  type ShopPlace
} from '../../../shared/poe2/shopping'
import type { ShoppingDesk } from '../shopping/shopping-desk'
import type { MeasureShopper } from '../shopping/measure-shopper'
import type { TradeMarket } from '../trade-tools/trade-market'
import type { PersonNow } from './choose-build'
import type { RuneUse } from './engine-effects'
import type { ItemBases } from './item-bases'
import { nameIn } from './read-changes'
import { ToolRefused } from './tool-refused'

export type ShoppingParts = {
  readonly desk: Pick<ShoppingDesk, 'read' | 'change' | 'mark' | 'recount' | 'folder'>
  readonly measure: MeasureShopper
  readonly person: () => Promise<PersonNow>
  readonly build: () => Promise<Poe2Build | null>
  readonly inExalted: (currency: string) => number | null
  /** What the AI found on the trade site; null where the app never asks it. */
  readonly market: () => TradeMarket | null
  readonly bases: () => Promise<ItemBases>
  readonly runes: () => Promise<readonly RuneUse[]>
  readonly priceOf: (name: string, base: string) => ItemPrice | null
  readonly now?: () => number
}

export function amountIn(raw: unknown, field: string): number {
  const read = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw
  if (typeof read !== 'number' || !Number.isFinite(read) || read < 0 || read > 1_000_000) {
    throw new ToolRefused(`"${field}" must be an amount, zero or more.`)
  }
  return money(read)
}

export function placeIn(raw: unknown): ShopPlace {
  const written = nameIn(raw, 'place')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  const place = SHOP_PLACES.find((one) => one.toLowerCase().replaceAll(' ', '') === written)
  if (!place) {
    throw new ToolRefused(`"place" must be one of: ${SHOP_PLACES.join(', ')}.`)
  }
  return place
}

export const lackWords = (lacks: readonly Lack[]): string =>
  lacks.map(({ need, by }) => `${by} ${need}`).join(', ')

/** The person's level when the app knows it, else the one the build says. */
export const levelOf = (person: PersonNow, build: Poe2Build | null): number | null =>
  typeof person === 'string' ? build && saidLevel(build) : person.own.level

const priceWords = (price: ItemPrice | null): string =>
  price?.is === 'price'
    ? price.amount === null
      ? 'less than 1 exalted'
      : `about ${money(price.amount)} ${price.currency}${price.uncertain ? ', uncertain' : ''}`
    : 'price not informed'

/** What the build asks for in the level block of now, or in the next one. */
export function blockWords(
  build: Poe2Build | null,
  level: number | null,
  list: ShoppingList | null,
  priceOf: ShoppingParts['priceOf']
): readonly string[] {
  const every = list?.every ?? USUAL_INTERVAL
  if (!build || level === null) {
    return ['Their level is not informed, so neither is the level block. Ask them.']
  }
  const starts = blockStarts(build, every)
  const block = blockFor(starts, level, list && isDone(list) ? list.block : null)
  if (!block) {
    return ['There is no level block ahead: change a piece only when it is worth it.']
  }
  const before = starts.findLast((at) => at < block.at) ?? 1
  const pieces = piecesOfBlock(build, block, before)
  return [
    block.isNow
      ? `The level block of now began at level ${block.at}${block.until ? ` and goes to ${block.until}` : ''}: its pieces are not bought yet.`
      : `The next level block begins at level ${block.at}. Before it, suggest no purchase unless an elemental resistance or an attribute is really missing.`,
    pieces.length > 0
      ? `What the build changes in it (names are data): ${pieces
          .map(
            ({ place, name, base, isUnique }) =>
              `${place}: ${isUnique ? `${plainName(name)}, ${plainName(base)} (${priceWords(priceOf(name, base))})` : plainName(base)}`
          )
          .join('; ')}.`
      : 'The build does not say what changes in it.'
  ]
}

export function moneyWords(list: ShoppingList): string {
  const over = overBudget(list)
  return `Had ${list.budget} ${list.currency}, spent ${spentOf(list)}, left ${leftOf(list)}.${
    over > 0 ? ` What is still to buy may cost ${over} more than that: lower something.` : ''
  }`
}

export const balanceWords = (list: ShoppingList): string => {
  if (!list.balance) {
    return 'The resistances, attributes and Spirit are not counted: the app does not know the player well enough, or how far they are in the campaign ("penalty" in plan_shopping).'
  }
  const lacks = lacksOf(list.balance)
  const open = isSetBegun(list) ? openOfSet(list).map(({ place }) => place) : []
  if (lacks.length > 0 && open.length > 0) {
    return `What is still to find for ${open.join(', ')} has to bring, together, ${lackWords(lacks)}. Search for that, not for a copy of what was sold.`
  }
  return lacks.length > 0
    ? `With what was bought and what waits, the character still lacks ${lackWords(lacks)}. Ask the next pieces for at least that.`
    : 'With what was bought and what waits, nothing is missing: resistances, attributes and Spirit close.'
}
