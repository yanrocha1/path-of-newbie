import { numbersText, saysSomething } from '../../../shared/poe2/build-tools'
import { officialBase } from '../../../shared/poe2/build/game-names'
import { placesFor } from '../../../shared/poe2/live'
import {
  buyingOrder,
  isSetBegun,
  isTheirs,
  lacksOf,
  LEAST_SPARES,
  leftBeside,
  missingWith,
  money,
  MOST_WAITING_OF_SET,
  openOfSet,
  USUAL_SLACK,
  whyNoSet,
  withKnown,
  withOffer,
  type GearSet,
  type SetProblem,
  type ShoppingList,
  type ShopPlace
} from '../../../shared/poe2/shopping'
import { adText, adTitle, type TradeAd } from '../../../shared/poe2/trade-tools'
import type { PutOn, Shopper } from '../shopping/measure-shopper'
import { offersFrom, runesThatHelp } from '../shopping/set-problem'
import { balanceNow, toPutOn, waitingToPutOn } from '../shopping/shopping-desk'
import type { TradeMarket } from '../trade-tools/trade-market'
import { MOST_TIME_MS } from './answer-time'
import { measuredBest, type Picked } from './measured-set'
import { costIn, marketOf, NOT_COUNTED, offerOf } from './shopping-offers'
import { balanceWords, lackWords, type ShoppingParts } from './shopping-words'
import { comparison } from './told-numbers'
import { ToolRefused } from './tool-refused'

/** Each time the site shows that something of the set changed, the count begins again. With the pause
 *  before each look, one more would not fit in the time of a tool. */
const MOST_ROUNDS = 2
/** The links and the last count still have to fit in it. */
const FOR_LINKS_MS = 5_000

/** From the cheapest way out to the dearest. */
async function planB(
  parts: ShoppingParts,
  list: ShoppingList,
  problem: SetProblem,
  { measured, chosen }: Shopper
): Promise<string> {
  const { empty, short, over } = whyNoSet(problem)
  const { currency } = list
  const runes = await parts.runes().catch(() => [])
  const put = runesThatHelp(problem, measured.emptyRunes, runes, chosen.build.character.level)
  const paid = list.pieces
    .filter(({ status }) => status === 'bought')
    .toSorted((a, b) => a.paid - b.paid)[0]
  const nearest = missingWith(problem, [])
  return [
    'Nothing found closes the resistances, attributes, Spirit and money together. No link was given: the player keeps wearing what they have.',
    ...(empty.length > 0 ? [`Nothing usable was found for: ${empty.join(', ')}.`] : []),
    ...(short.length > 0
      ? [`Even the best of each place leaves missing ${lackWords(short)}.`]
      : []),
    ...(over > 0
      ? [`Even the cheapest of each place costs ${money(over)} ${currency} too much.`]
      : []),
    'Offer the player only the first of these that works, in one or two sentences:',
    ...(put && put.length > 0
      ? [
          `1. Runes, the cheapest: ${put.map(({ slot, name }) => `${name} in the free socket of ${slot}`).join('; ')}. Then the player copies those pieces in the game again, and you call choose_set.`
        ]
      : ['1. Runes: no free armour socket of theirs, with a rune of their level, closes it.']),
    `2. Share it among the pieces not bought yet (${problem.places.join(', ')}): together they have to bring ${lackWords(nearest) || 'nothing more'}. Change those pieces with plan_shopping, search their places again with a part of it as the "min" of a line in each, and call choose_set.`,
    ...(paid
      ? [
          `3. Only as the last way: replace a piece already paid. The least loss is ${paid.place}, which cost ${paid.paid} ${currency}. Say the loss and let the player decide.`
        ]
      : [])
  ].join('\n')
}

/** Chooses the whole set in this computer, from what was already found, and gives the links in the order
 *  to buy. Nothing goes to the player while one sale could undo what they paid. */
export async function chooseSet(
  parts: ShoppingParts,
  args: Record<string, unknown>,
  signal: AbortSignal
): Promise<string> {
  const { desk, inExalted } = parts
  const market = marketOf(parts)
  const folder = await desk.folder()
  const list = await desk.read()
  const open = list ? openOfSet(list).map(({ place }) => place) : []
  if (!list || open.length === 0) {
    throw new ToolRefused(
      'The list has no piece of a set still to find. In plan_shopping, "in_set" marks the ones that only together close resistances, attributes or Spirit.'
    )
  }
  const unseen = open.filter((place) => market.foundFor(place) === null)
  if (unseen.length > 0) {
    throw new ToolRefused(
      `First look once for each of these places, with "for_place" in find_items_for_sale: ${unseen.join(', ')}. ${isSetBegun(list) ? balanceWords(list) : ''} Before that, tell the player that you will look for the whole set at once, and that it takes a minute or two, or more when the site asks for a pause.`
    )
  }

  const { now = Date.now } = parts
  const lastLook = now() + MOST_TIME_MS - FOR_LINKS_MS
  const isLate = (): boolean => now() >= lastLook
  const { goal, penalty } = list
  const isBegun = isSetBegun(list)
  const fixed = [...toPutOn(list.pieces), ...waitingToPutOn(list.pieces)]
  const read = async (pieces: readonly PutOn[], without: readonly ShopPlace[] = []) => {
    const shopper = await parts.measure({ pieces, penalty, without }, signal)
    const balance = balanceNow(shopper, goal)
    if (!balance) {
      throw new ToolRefused(NOT_COUNTED)
    }
    return { shopper, balance }
  }
  const bare = await read(fixed, open)
  const bases = await parts.bases()
  // One that the engine cannot put on would end the count of all the others.
  const isKnown = (place: ShopPlace, { base }: TradeAd): boolean => {
    const places: readonly string[] = placesFor(bases.get(base)?.kind ?? null)
    return officialBase(base) === base && places.includes(place)
  }
  const forOthers = list.pieces.reduce(
    (sum, { inSet, status, most }) =>
      sum + (!inSet && (status === 'planned' || status === 'gone') ? most : 0),
    0
  )
  const costOf = (ad: TradeAd): number | null => {
    try {
      return costIn(ad, list, inExalted)
    } catch {
      return null
    }
  }

  let seenNow: ReadonlySet<string> = new Set()
  for (let round = 1; ; round += 1) {
    signal.throwIfAborted()
    const found = new Map(
      open.map((place) => {
        const ads = market.foundFor(place) ?? []
        return [place, ads.filter((ad) => !isTheirs(list, ad.id) && isKnown(place, ad))] as const
      })
    )
    const ads = new Map([...found.values()].flat().map((ad) => [ad.id, ad]))
    const problem: SetProblem = {
      places: open,
      offers: offersFrom(
        found,
        bare.shopper.chosen.build.character.level,
        costOf,
        bare.shopper.measured.chaosImmune
      ),
      ...bare.balance,
      slack: USUAL_SLACK,
      // What the other pieces of the plan may cost is theirs.
      budget: Math.max(0, leftBeside(list, null) - forOthers)
    }
    const putOn = ({ chosen }: GearSet): readonly PutOn[] => [
      ...fixed,
      ...chosen.map(({ place, id }) => ({ place, text: adText(ads.get(id)!) }))
    ]
    const picked =
      (await measuredBest(problem, putOn, read, isLate)) ??
      // With something already paid, the goal alone is better than starting over.
      (isBegun ? await measuredBest({ ...problem, slack: 0 }, putOn, read, isLate) : null)
    if (!picked) {
      return planB(parts, list, problem, bare.shopper)
    }
    const { set } = picked
    const rare = [...set.spares].filter(([, many]) => many < LEAST_SPARES)
    if (rare.length > 0 && !isBegun) {
      return `The set closes, but it may not begin: ${rare.map(([place, many]) => `${place} has only ${many + 1} that would do`).join('; ')}, and each piece needs at least three. No link was given. Change the plan before the first purchase: look again for those places with less asked, or let another piece bring more. Tell the player in one sentence.`
    }
    if (rare.length > 0 && args.go_on !== true) {
      return `Warn the player before they spend more: ${rare.map(([place, many]) => `${place} has only ${many + 1} that would still do`).join('; ')}. If it sells, what they already paid may not close. No link was given. Ask whether to go on, and only if they say yes call choose_set with "go_on": true; otherwise search those places again.`
    }
    const inOrder = buyingOrder(set).map((one) => ({ ...one, ad: ads.get(one.id)! }))
    const giving = { list, folder, picked, market, signal, fixed }
    const checked =
      round > MOST_ROUNDS || isLate()
        ? { ads: null, why: '', isLate: true }
        : await market.check(
            inOrder.map(({ ad }) => ad),
            lastLook - now()
          )
    if (checked.ads === null && checked.isLate) {
      // First what may be gone: then nothing was spent yet on the rest.
      const isSeen = ({ ad }: (typeof inOrder)[number]): boolean => seenNow.has(ad.id)
      const unsure = inOrder.filter((one) => !isSeen(one))
      const first = [...unsure, ...inOrder.filter(isSeen)]
      return give(parts, { ...giving, inOrder: first, unsure: unsure.map(({ place }) => place) })
    }
    if (checked.ads === null) {
      return `The set is chosen, but the site could not confirm that it is still for sale, so no link was given. ${checked.why}`
    }
    const still = new Map(checked.ads.map((ad) => [ad.id, ad]))
    const isSame = inOrder.every(({ ad }) => {
      const now = still.get(ad.id)
      return now && adText(now) === adText(ad) && costOf(now) === costOf(ad)
    })
    if (isSame) {
      return give(parts, { ...giving, inOrder, unsure: [] })
    }
    seenNow = new Set(still.keys())
  }
}

async function give(
  { desk, measure }: ShoppingParts,
  of: {
    readonly list: ShoppingList
    readonly folder: string
    readonly picked: Picked
    readonly inOrder: readonly { place: ShopPlace; cost: number; ad: TradeAd }[]
    readonly market: TradeMarket
    readonly signal: AbortSignal
    readonly fixed: readonly PutOn[]
    /** Nobody saw on the site, just now, that these are still for sale. */
    readonly unsure: readonly ShopPlace[]
  }
): Promise<string> {
  const { list, folder, picked, inOrder, market, signal, fixed, unsure } = of
  const { spares } = picked.set
  const waiting = list.pieces.filter(({ status }) => status === 'waiting').length
  const links: (Pick<(typeof inOrder)[number], 'place' | 'cost' | 'ad'> & {
    readonly link: string
    readonly receipt: string
  })[] = []
  for (const one of inOrder.slice(0, Math.max(0, MOST_WAITING_OF_SET - waiting))) {
    const made = await market.quickLink(one.ad)
    if (!made) {
      // The ones after it are easier: without this one they may be worth nothing.
      break
    }
    links.push({ ...one, ...made })
  }
  if (links.length === 0) {
    throw new ToolRefused(
      waiting >= MOST_WAITING_OF_SET
        ? 'The player already has the links that may wait at once. Wait until they say of one that they bought it or that it is gone.'
        : 'A link that opens only the first piece could not be made. Search that place again.'
    )
  }
  let isLate = false
  // The AI was already told that nothing was changed.
  signal.throwIfAborted()
  await desk.change((now) => {
    // Something was bought or lost meanwhile: this set was chosen for another moment.
    isLate = now?.at !== list.at
    if (!now || isLate) {
      return now
    }
    const linked = links.reduce(
      (all, { place, ad, cost, link }) =>
        withOffer(all, place, offerOf(ad, { cost, link, before: {}, after: {} })),
      now
    )
    return withKnown(linked, ({ place }) => {
      const many = spares.get(place)
      return many === undefined ? {} : { spares: many }
    })
  }, folder)
  if (isLate) {
    throw new ToolRefused('The list changed meanwhile. Call choose_set again.')
  }
  const before = await measure({ pieces: fixed, penalty: list.penalty }, signal)
  await desk.recount(folder, signal)
  const table = comparison(before.chosen, before.measured, [
    { name: 'Set', draft: 'set', chosen: picked.after.chosen, measured: picked.after.measured }
  ])
  const rest = inOrder.length - links.length
  return [
    numbersText(table, saysSomething(table)),
    ...links.map(({ receipt }) => receipt),
    `${unsure.length > 0 ? 'The best set found' : 'The whole set was read on the site a moment ago and'} closes: ${lackWords(lacksOf(picked.balance)) || 'nothing is missing'}. It costs ${money(picked.set.cost)} ${list.currency}. The player sees one button for each link here and in the "O que melhorar" ("What to improve") tab, in this order:`,
    ...links.map(
      ({ place, ad }, at) =>
        `${at + 1}. ${place}: ${adTitle(ad)}, ${ad.amount} ${ad.currency}, ${spares.get(place)} substitutes`
    ),
    ...(rest > 0
      ? [`${rest} more after these: call choose_set again when the player marked them.`]
      : []),
    ...(unsure.length > 0
      ? [
          `There was no time to see again on the site that these are still for sale: ${unsure.join(', ')}. They were when they were searched. Tell the player so in a few words, and to open every link before paying for the first: if one opens empty, buy none and say which.`
        ]
      : []),
    'Tell them, in at most three sentences: buy in this order, one right after the other; if one is gone, stop there and say so; keep wearing the old pieces until the app says the new ones may go on. Never list the substitutes. Only the player buys.'
  ].join('\n')
}
