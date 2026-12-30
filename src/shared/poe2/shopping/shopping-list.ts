import { PRICE_CURRENCIES, type PriceCurrency } from '../prices/price-file'
import { tradePage } from '../web/trade-page'
import { INTERVALS, USUAL_INTERVAL } from './level-blocks'
import { NEEDS, type Balance } from './shopping-balance'
import { SHOP_PLACES, type ShopPlace } from './shop-places'

/** Where a piece changes these, the person sees it before and after. */
export const OFFER_NUMBERS = [
  'damage',
  'explosion',
  'life',
  'shield',
  'fire',
  'cold',
  'lightning',
  'chaos'
] as const
export type OfferNumber = (typeof OFFER_NUMBERS)[number]
export type OfferNumbers = Partial<Readonly<Record<OfferNumber, number>>>

export type Offer = {
  /** So that a late press never marks another one found meanwhile. */
  readonly id: string
  readonly name: string
  /** As the seller asks. */
  readonly amount: number
  readonly currency: string
  /** In the currency of the list. */
  readonly cost: number
  readonly link: string
  readonly text: string
  readonly before: OfferNumbers
  readonly after: OfferNumbers
  readonly at: number
}

/** `waiting`: the person has its link and said nothing yet. */
export const PIECE_STATUS = ['planned', 'waiting', 'bought', 'gone'] as const
export type PieceStatus = (typeof PIECE_STATUS)[number]

export type ShoppingPiece = {
  readonly place: ShopPlace
  /** What to look for, in the person's language, as the three below. */
  readonly what: string
  readonly needs: readonly string[]
  readonly why: string
  readonly old: string
  readonly levels: readonly [number, number] | null
  /** The most to pay, in the currency of the list. */
  readonly most: number
  /** One of those that only together close the resistances, the attributes and the Spirit. */
  readonly inSet: boolean
  /** How many others would do in its place; null while nobody counted. */
  readonly spares: number | null
  readonly status: PieceStatus
  readonly offer: Offer | null
  readonly paid: number
  /** The app saw the person wear it after they bought it. */
  readonly isWorn: boolean
  /** The text of what they wore there when they bought it: another text there is the new piece. */
  readonly wasOn: string | null
  /** False while putting it on alone would leave the character short of something. */
  readonly mayWear: boolean | null
}

export type ShoppingList = {
  readonly version: 1
  readonly currency: PriceCurrency
  /** What the person had before the first piece. */
  readonly budget: number
  readonly every: number
  /** The level block it is for, by where it begins. */
  readonly block: number | null
  /** What each elemental resistance has to reach. */
  readonly goal: number
  /** What the elemental resistances lose now, when the level alone does not say it. */
  readonly penalty: number | null
  /** The most important first. */
  readonly pieces: readonly ShoppingPiece[]
  readonly balance: Balance | null
  /** The last thing that changed the count of the others. */
  readonly news: { readonly place: ShopPlace; readonly is: 'bought' | 'gone' } | null
  readonly at: number
}

export const MOST_WAITING = 2
export const MOST_WAITING_OF_SET = 4
export const LONGEST_LINE = 160

/** An amount of money, without the tail of a division. */
export const money = (amount: number): number => Math.round(amount * 100) / 100

const sum = (all: readonly number[]): number => money(all.reduce((total, one) => total + one, 0))

export const spentOf = ({ pieces }: Pick<ShoppingList, 'pieces'>): number =>
  sum(pieces.map(({ status, paid }) => (status === 'bought' ? paid : 0)))

export const leftOf = (list: Pick<ShoppingList, 'pieces' | 'budget'>): number =>
  money(list.budget - spentOf(list))

/** What is left once the person buys what waits for them, but for one place. */
export const leftBeside = (list: ShoppingList, place: ShopPlace | null): number =>
  money(
    leftOf(list) -
      sum(
        list.pieces.map((one) =>
          one.status === 'waiting' && one.place !== place ? (one.offer?.cost ?? 0) : 0
        )
      )
  )

/** What the rest of the plan would need beyond the money; zero when it all fits. */
export const overBudget = (list: ShoppingList): number =>
  Math.max(
    0,
    money(
      sum(
        list.pieces.map(({ status, most }) =>
          status === 'planned' || status === 'gone' ? most : 0
        )
      ) - leftBeside(list, null)
    )
  )

/** Those of the set still to find. */
export const openOfSet = ({ pieces }: Pick<ShoppingList, 'pieces'>): readonly ShoppingPiece[] =>
  pieces.filter(({ inSet, status }) => inSet && (status === 'planned' || status === 'gone'))

/** The person has a link of it, or paid for a piece of it. */
export const isSetBegun = ({ pieces }: Pick<ShoppingList, 'pieces'>): boolean =>
  pieces.some(({ inSet, status }) => inSet && (status === 'waiting' || status === 'bought'))

export const isDone = ({ pieces }: Pick<ShoppingList, 'pieces'>): boolean =>
  pieces.length > 0 && pieces.every(({ status }) => status === 'bought')

export const pieceAt = (list: ShoppingList, place: ShopPlace): ShoppingPiece | null =>
  list.pieces.find((one) => one.place === place) ?? null

/** Bought, or waiting for them, in any place: it is one item, and never goes to a second place. */
export const isTheirs = ({ pieces }: Pick<ShoppingList, 'pieces'>, offer: string): boolean =>
  pieces.some(
    ({ status, offer: one }) => (status === 'waiting' || status === 'bought') && one?.id === offer
  )

const withPiece = (list: ShoppingList, piece: ShoppingPiece): ShoppingList => ({
  ...list,
  pieces: list.pieces.map((one) => (one.place === piece.place ? piece : one))
})

export type OfferRefused = 'no-place' | 'bought' | 'too-many' | 'no-money' | 'over-price'

/** Why an offer cannot go to the person now; null when it can. */
export function offerRefused(
  list: ShoppingList,
  place: ShopPlace,
  cost: number
): OfferRefused | null {
  const piece = pieceAt(list, place)
  if (!piece) {
    return 'no-place'
  }
  if (piece.status === 'bought') {
    return 'bought'
  }
  const waiting = list.pieces.filter((one) => one.status === 'waiting' && one.place !== place)
  if (waiting.length >= (piece.inSet ? MOST_WAITING_OF_SET : MOST_WAITING)) {
    return 'too-many'
  }
  if (cost > leftBeside(list, place)) {
    return 'no-money'
  }
  // A set shares its money among its pieces.
  return cost > piece.most && !piece.inSet ? 'over-price' : null
}

export function withOffer(list: ShoppingList, place: ShopPlace, offer: Offer): ShoppingList {
  const piece = pieceAt(list, place)
  return piece ? withPiece(list, { ...piece, offer, status: 'waiting', mayWear: null }) : list
}

/** What the app learned of the pieces meanwhile. */
export const withKnown = (
  list: ShoppingList,
  known: (piece: ShoppingPiece) => Partial<Pick<ShoppingPiece, 'isWorn' | 'mayWear' | 'spares'>>
): ShoppingList => ({ ...list, pieces: list.pieces.map((one) => ({ ...one, ...known(one) })) })

export type Marked = 'bought' | 'gone' | 'waiting'

/** `waiting` takes back a press by mistake. Null when the piece is no longer what the person saw. */
export function marked(
  list: ShoppingList,
  { place, offer, as }: { readonly place: ShopPlace; readonly offer: string; readonly as: Marked },
  { paid, wasOn = null }: { readonly paid?: number; readonly wasOn?: string | null } = {}
): ShoppingList | null {
  const piece = pieceAt(list, place)
  if (!piece?.offer || piece.offer.id !== offer || piece.status === as) {
    return null
  }
  if (as === 'gone' && piece.status === 'bought') {
    return null
  }
  return {
    ...withPiece(list, {
      ...piece,
      status: as,
      paid: as === 'bought' ? money(paid ?? piece.offer.cost) : 0,
      isWorn: false,
      wasOn: as === 'bought' ? wasOn : null,
      mayWear: null
    }),
    news: as === 'waiting' ? null : { place, is: as }
  }
}

type Fields = Partial<Readonly<Record<string, unknown>>>
const fieldsOf = (value: unknown): Fields =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
const isLine = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= LONGEST_LINE

function offerIn(raw: unknown): Offer | null {
  const { id, name, amount, currency, cost, link, text, before, after, at } = fieldsOf(raw)
  const address = tradePage(link)
  const numbers = (from: unknown): OfferNumbers =>
    Object.fromEntries(
      OFFER_NUMBERS.flatMap((one) => {
        const value = fieldsOf(from)[one]
        return typeof value === 'number' && Number.isFinite(value) ? [[one, value]] : []
      })
    )
  return isLine(id) &&
    isLine(name) &&
    isAmount(amount) &&
    isLine(currency) &&
    isAmount(cost) &&
    address !== null &&
    typeof text === 'string' &&
    isAmount(at)
    ? {
        id,
        name,
        amount,
        currency,
        cost,
        link: address,
        text,
        at,
        before: numbers(before),
        after: numbers(after)
      }
    : null
}

function pieceIn(raw: unknown): ShoppingPiece | null {
  const of = fieldsOf(raw)
  const place = SHOP_PLACES.find((one) => one === of.place)
  const status = PIECE_STATUS.find((one) => one === of.status)
  const offer = offerIn(of.offer)
  const { what, why, old, most, paid, spares } = of
  const needs = Array.isArray(of.needs) ? of.needs.filter(isLine) : []
  const levels = Array.isArray(of.levels) ? of.levels : []
  const [from, to] = levels
  if (!place || !status || !isLine(what) || !isLine(why) || !isLine(old) || !isAmount(most)) {
    return null
  }
  return {
    place,
    what,
    why,
    old,
    needs,
    most,
    levels: isAmount(from) && isAmount(to) ? [from, to] : null,
    inSet: of.inSet === true,
    spares: isAmount(spares) ? spares : null,
    // Without its offer there is nothing to have bought or lost.
    status: offer ? status : 'planned',
    offer,
    paid: isAmount(paid) ? paid : 0,
    isWorn: of.isWorn === true,
    wasOn: typeof of.wasOn === 'string' ? of.wasOn : null,
    mayWear: typeof of.mayWear === 'boolean' ? of.mayWear : null
  }
}

function balanceIn(raw: unknown): Balance | null {
  const { has, asks } = fieldsOf(raw)
  const isWhole = [has, asks].every((side) =>
    NEEDS.every((need) => Number.isFinite(fieldsOf(side)[need]))
  )
  return isWhole ? (raw as Balance) : null
}

/** What a file or another process gave, or null when it is not a list. */
export function shoppingListIn(raw: unknown): ShoppingList | null {
  const of = fieldsOf(raw)
  const currency = PRICE_CURRENCIES.find((one) => one === of.currency)
  if (of.version !== 1 || !currency || !isAmount(of.budget) || !Array.isArray(of.pieces)) {
    return null
  }
  const places = new Set<ShopPlace>()
  const pieces = of.pieces.flatMap((one) => {
    const piece = pieceIn(one)
    if (!piece || places.has(piece.place)) {
      return []
    }
    places.add(piece.place)
    return [piece]
  })
  const { every, block, goal, penalty, at } = of
  const news = fieldsOf(of.news)
  const newsPlace = SHOP_PLACES.find((one) => one === news.place)
  const is = news.is === 'bought' || news.is === 'gone' ? news.is : null
  return {
    version: 1,
    currency,
    budget: of.budget,
    every:
      isAmount(every) && every >= INTERVALS.least && every <= INTERVALS.most
        ? every
        : USUAL_INTERVAL,
    block: isAmount(block) ? block : null,
    goal: isAmount(goal) ? goal : 0,
    penalty: isAmount(penalty) ? penalty : null,
    pieces,
    balance: balanceIn(of.balance),
    news: newsPlace && is ? { place: newsPlace, is } : null,
    at: isAmount(at) ? at : 0
  }
}
