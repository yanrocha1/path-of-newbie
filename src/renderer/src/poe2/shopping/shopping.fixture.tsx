// The tab What to improve with invented lists: nobody's items, prices or links.
import {
  tally,
  type Offer,
  type ShoppingList,
  type ShoppingPiece
} from '../../../../shared/poe2/shopping'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { inApp, pause } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'

const TODAY = new Date(2026, 0, 2, 14).getTime()

const offer = (name: string, change: Partial<Offer>): Offer => ({
  id: name,
  name,
  amount: 20,
  currency: 'divine',
  cost: 20,
  link: 'https://www.pathofexile.com/trade2/search/poe2/Pretend/invented',
  text: `Rarity: Rare\n${name}\nSapphire Ring\n--------\nItem Level: 40`,
  before: { damage: 41200, life: 1610, cold: 53, chaos: 12 },
  after: { damage: 43900, life: 1698, cold: 75, chaos: 12 },
  at: TODAY,
  ...change
})
const piece = (
  place: ShoppingPiece['place'],
  what: string,
  change: Partial<ShoppingPiece> = {}
): ShoppingPiece => ({
  place,
  what,
  needs: [],
  why: 'Fecha a sua resistência a dano de frio.',
  old: 'guarde para outro personagem.',
  levels: [40, 45],
  most: 20,
  inSet: false,
  spares: null,
  status: 'planned',
  offer: null,
  paid: 0,
  isWorn: false,
  wasOn: null,
  mayWear: null,
  ...change
})

const PT: ShoppingList = {
  version: 1,
  currency: 'divine',
  budget: 120,
  every: 15,
  block: 30,
  goal: 75,
  penalty: null,
  pieces: [
    piece('Ring 1', 'Anel com vida e resistência', {
      status: 'waiting',
      offer: offer('Storm Shelter', {}),
      inSet: true,
      spares: 4
    }),
    piece('Weapon 1', 'Arma com mais dano', { most: 45 }),
    piece('Boots', 'Botas com velocidade e resistência', { most: 15, inSet: true }),
    piece('Amulet', 'Amuleto com Spirit', {
      status: 'bought',
      offer: offer('Quiet Charm', { id: 'quiet' }),
      paid: 24
    }),
    piece('Belt', 'Cinto com vida', {
      status: 'gone',
      offer: offer('Ash Turn', { id: 'ash' }),
      most: 10
    })
  ],
  balance: {
    has: tally(
      (need) => ({ fire: 66, cold: 82, lightning: 75, strength: 90 })[need as 'fire'] ?? 60
    ),
    asks: tally((need) =>
      need === 'fire' || need === 'cold' || need === 'lightning' ? 75 : need === 'spirit' ? 0 : 60
    )
  },
  news: { place: 'Belt', is: 'gone' },
  at: TODAY
}

const say = (what: string, why: string, old: string) => ({ what, why, old })
const WORDS_IN_ENGLISH = [
  say(
    'Ring with cold and life',
    'It closes your cold resistance.',
    'keep it for another character.'
  ),
  say('Weapon with more damage', 'Your damage comes from it.', 'sell it.'),
  say('Boots with speed and lightning', 'They close lightning.', 'sell them.'),
  say('Amulet with Spirit', 'It pays for one more aura.', 'keep it.'),
  say('Belt with life', 'The cheapest life.', 'sell it.')
]
const EN: ShoppingList = {
  ...PT,
  pieces: PT.pieces.map((one, at) => ({ ...one, ...WORDS_IN_ENGLISH[at] }))
}

const planned: ShoppingList = {
  ...PT,
  news: null,
  balance: null,
  pieces: PT.pieces.map((one) => ({
    ...one,
    status: 'planned',
    offer: null,
    spares: null,
    paid: 0
  }))
}
/** Of a set the app only gives the numbers of the whole, in the conversation. */
const alone = { before: {}, after: {} }
const inSet: ShoppingList = {
  ...PT,
  news: null,
  pieces: [
    { ...PT.pieces[0]!, offer: offer('Storm Shelter', alone) },
    {
      ...PT.pieces[2]!,
      status: 'waiting',
      offer: offer('Far Step', {
        ...alone,
        amount: 380,
        currency: 'exalted',
        cost: 12.5
      }),
      spares: 2,
      why: 'Fecha a resistência a dano elétrico e deixa você mais rápido.'
    },
    { ...PT.pieces[3]!, mayWear: false },
    PT.pieces[1]!
  ]
}
const done: ShoppingList = {
  ...PT,
  news: { place: 'Belt', is: 'bought' },
  balance: { ...PT.balance!, has: tally(() => 82) },
  pieces: PT.pieces.map((one) => ({
    ...one,
    status: 'bought',
    offer: one.offer ?? offer(one.place === 'Boots' ? 'Far Step' : 'Pale Root', {}),
    paid: 18,
    isWorn: one.place !== 'Belt'
  }))
}

const shop = (shopping?: ShoppingList, language: 'pt' | 'en' = 'pt', press: string[] = []) =>
  inApp({ tab: 'shop', level: 30, language, press, ...(shopping && { shopping }) })

export const empty = shop()
export const emptyEnglish = shop(undefined, 'en')
export const plan = shop(planned)
export const list = shop(PT)
export const listEnglish = shop(EN, 'en')
export const more = shop(PT, 'pt', ['Mais opções'])
export const money = shop(PT, 'pt', ['Mais opções', 'Seu dinheiro'])
export const set = shop(inSet)
export const setEnglish = shop(inSet, 'en')
/** An item was just copied, and the list keeps its buttons. */
export const setCopied = inApp({ tab: 'shop', level: 30, shopping: inSet, isNew: true })
export const setCopiedEnglish = inApp({
  tab: 'shop',
  level: 30,
  shopping: inSet,
  isNew: true,
  language: 'en'
})
/** One piece only, bought while nothing could be kept. */
const one = shop({ ...PT, pieces: [PT.pieces[0]!] })
export const oneNotKept = defineFixture({
  ...one,
  interact: async (root) => {
    await one.interact?.(root)
    pretendAlso({
      poe2Shopping: {
        mark: async () => {
          throw new Error('Pretended: nothing is kept')
        }
      }
    })
    const buttons = [...document.querySelectorAll('button')]
    buttons.find(({ textContent }) => textContent === 'Comprei')?.click()
    await pause()
  }
})
export const allBought = shop(done)
export const example = inApp({ tab: 'shop', character: 'example' })
