import { expect, it, vi } from 'vitest'
import { TABLETS } from '../../../shared/poe2/copied-item/tablets.test-support'
import { UNWORN_ITEMS } from '../../../shared/poe2/copied-item/any-item.test-support'
import {
  inEnglish,
  inPortuguese,
  item
} from '../../../shared/poe2/copied-item/game-text.test-support'
import { priceOfStack, type Prices } from '../../../shared/poe2/prices'
import { itemInEnglish } from '../item-language'
import { createCopiedItemDesk } from './copied-item-desk'
import { createCopiedList } from './copied-list-desk'

type Outside = Parameters<typeof createCopiedItemDesk>[0]

/** Whoever is in play is not known: what is worn waits for that. */
const judge = vi.fn(async () => ({ reading: null, why: 'which-character' }) as const)
const wear = vi.fn<NonNullable<Outside['wear']>>()

async function copied(text: string, more: Partial<Outside> = {}, isTwice = false) {
  judge.mockClear()
  const desk = createCopiedItemDesk({
    judge,
    wear,
    build: async () => null,
    inEnglish: itemInEnglish,
    asksWorth: () => true,
    worthOf: async () => {},
    changed: () => {},
    ...more
  })
  desk.take(text)
  await vi.waitFor(() => expect(desk.card()?.result).toBeTruthy())
  if (isTwice) {
    await desk.wearing(text)
  }
  return desk
}

it.each(
  Object.entries(TABLETS).flatMap(([kind, { en, pt }]) => [
    [kind, 'English', en],
    [kind, 'Portuguese', pt]
  ])
)(
  'answers a %s tablet in %s at once, without asking who plays or which build',
  async (kind, language, text) => {
    const desk = await copied(text)
    expect(judge).not.toHaveBeenCalled()
    expect(desk.card()).toMatchObject({
      about: { type: 'tablet', line: expect.stringMatching(/^(?:Adds Abysses|Adiciona Abismos)/) },
      result: { why: 'not-equipment', alone: null, needs: [], sale: null }
    })
    // Nothing came of it, and the card does not go on as if it were on its way.
    await vi.waitFor(() => expect(desk.card()?.asksWorth).toBeUndefined())
    // Nobody finds a unique by a name whose English is not known.
    const isUnnamed = kind === 'unique' && language === 'Portuguese'
    expect(desk.card()?.worth).toEqual(isUnnamed ? { is: 'unasked' } : undefined)
  }
)

it('takes a tablet copied twice as one more copy, not as something worn', async () => {
  const desk = await copied(TABLETS.rare.pt, {}, true)
  expect(wear).not.toHaveBeenCalled()
  expect(desk.card()?.kept).toBeUndefined()
})

it.each(
  Object.entries(UNWORN_ITEMS).flatMap(([kind, { en, pt }]) => [
    [kind, 'English', en],
    [kind, 'Portuguese', pt]
  ])
)('answers a %s in %s at once too, and compares it with nothing', async (kind, language, text) => {
  const desk = await copied(text)
  // The game no longer has this sentence, so it has no translation.
  const missed =
    kind === 'waystone' && language === 'Portuguese'
      ? ['Quantidade de itens encontrados no mapa aumentada em 25%']
      : []
  expect(judge).not.toHaveBeenCalled()
  expect(desk.card()).toMatchObject({
    about: { type: expect.any(String) },
    result: { why: 'not-equipment', needs: [], sale: null, search: null, missed }
  })
})

it('never puts in the list what nobody wears, also of a kind the app never saw, nor measures it', async () => {
  const measure = vi.fn(async () => ({ reading: null }))
  const list = createCopiedList({
    stand: async () => ({ key: 'bow', owner: 'ana', level: 30, why: null }),
    judge: measure,
    build: async () => null,
    valueOf: () => null,
    isBusy: () => false,
    changed: () => {}
  })
  list.watch(true)
  const inList: Partial<Outside> = { taken: list.taken, measured: list.measured }
  const unseen = item(inEnglish('Pretend Devices', 'Normal', 'Pretend Lantern'), ['Glows.'])
  const all = [...Object.values(TABLETS), ...Object.values(UNWORN_ITEMS)]
  for (const text of [unseen, ...all.flatMap(({ en, pt }) => [en, pt])]) {
    const desk = await copied(text, inList)
    expect(desk.card()?.about).toBeDefined()
    await list.ordered(AbortSignal.timeout(1000))
    expect(list.state().items).toEqual([])
  }
  expect(measure).not.toHaveBeenCalled()
  await copied(
    item(inEnglish('Rings', 'Rare', 'Pretend Loop', 'Iron Ring'), ['+5 to Strength']),
    inList
  )
  await list.ordered(AbortSignal.timeout(1000))
  expect(list.state().items.map(({ head }) => head.name)).toEqual(['Pretend Loop'])
  expect(measure).toHaveBeenCalledOnce()
})

it('reads the name of a gem in Portuguese, for its picture, its place in the build and its value', async () => {
  const gemIn = vi.fn(async () => ({ is: 'in', skills: ['Comet'] }) as const)
  const desk = await copied(UNWORN_ITEMS.supportGem.pt, { more: { gemIn } })
  await vi.waitFor(() => expect(desk.card()?.about?.gem).toEqual({ is: 'in', skills: ['Comet'] }))
  expect(gemIn).toHaveBeenCalledExactlyOnceWith('Controlled Destruction')
  expect(desk.card()?.head.said?.name).toBe('Destruição Controlada')
  // Another build: the gem has another place in it.
  gemIn.mockResolvedValue({ is: 'none', skills: [] } as never)
  desk.buildChanged(true)
  await vi.waitFor(() => expect(desk.card()?.about?.gem?.is).toBe('none'))
})

it('says nothing of a gem whose name in English is not known, and does not look for it', async () => {
  const gemIn = vi.fn(async () => ({ is: 'none', skills: [] }) as const)
  const worthOf = vi.fn(async () => {})
  const unread = UNWORN_ITEMS.gem.pt.replace('Centelha', 'Faísca Inventada')
  const desk = await copied(unread, { worthOf, more: { gemIn } })
  await Promise.resolve()
  expect(desk.card()?.head.name).toBe('Faísca Inventada')
  // The build has it by its name in English, and the site refuses the whole search by another.
  expect(gemIn).not.toHaveBeenCalled()
  expect(worthOf).not.toHaveBeenCalled()
  expect(desk.card()?.asksWorth).toBeUndefined()
})

it('finds the price of an uncut gem in Portuguese by its name and level in English', async () => {
  const priceOfStack = vi.fn(() => null)
  await copied(UNWORN_ITEMS.uncutGem.pt, { priceOfStack })
  expect(priceOfStack).toHaveBeenCalledWith(
    expect.stringMatching(
      /^Item Class: Uncut Skill Gems\nRarity: Currency\nUncut Skill Gem\n[^]*^Level: 14$/m
    )
  )
})

it('finds the price of a pile copied in Portuguese, and never looks for it on the site', async () => {
  const text = item(inPortuguese('Moedas Empilháveis', 'Moeda', 'Orbe da Alquimia'), [
    'Tamanho da Pilha: 7/20'
  ])
  const prices: Prices = {
    is: 'ready',
    league: 'Pretend',
    at: 0,
    rates: { exalted: 1, chaos: 12, divine: 240 },
    prices: {},
    stacks: { at: 0, currency: 'exalted', prices: { 'Orb of Alchemy': 2 } }
  }
  const worthOf = vi.fn(async () => {})
  const desk = await copied(text, { worthOf, priceOfStack: (one) => priceOfStack(prices, one, 0) })
  expect(desk.card()).toMatchObject({
    head: { name: 'Orb of Alchemy', said: { name: 'Orbe da Alquimia' } },
    price: { is: 'price', amount: 2, currency: 'exalted', pile: 7 }
  })
  expect(worthOf).not.toHaveBeenCalled()
})

it('shows the names of the campaign only after it is sure that the person wants them', async () => {
  const text = item(inEnglish('Quest Items', 'Quest', "Count Geonor's Pretend Ring"), ['Pretend.'])
  const hidden = await copied(text, { more: { showsStory: async () => false } })
  await Promise.resolve()
  expect(hidden.card()).toMatchObject({ head: { name: null }, about: { hidden: true } })
  const shown = await copied(text, { more: { showsStory: async () => true } })
  await vi.waitFor(() => expect(shown.card()?.head.name).toBe("Count Geonor's Pretend Ring"))
  expect(shown.card()?.about?.hidden).toBeUndefined()
})
