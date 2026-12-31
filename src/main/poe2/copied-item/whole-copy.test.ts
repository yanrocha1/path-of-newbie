import { expect, it, vi } from 'vitest'
import type { CopiedAdjusted } from '../../../shared/poe2/copied-item'
import { EVERY_LINE, type CopiedWorth, type TradeQuery } from '../../../shared/poe2/trade'
import type { AdjustedOf, WorthOf } from './asking-worth'
import { createCopiedItemDesk } from './copied-item-desk'

const RING =
  'Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\n+55 to maximum Life'
const UNIQUE =
  'Item Class: Belts\nRarity: Unique\nPretend Bond\nHeavy Belt\n--------\n+55 to maximum Life'
const search: TradeQuery = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const NONE: NonNullable<CopiedAdjusted['found']> = {
  worth: { is: 'none', search },
  chose: [{ key: 'line # to maximum life', says: ['+55 to maximum Life'], min: 55 }],
  total: 0,
  ads: []
}
const settled = (): Promise<void> => new Promise((done) => setTimeout(done, 5))

function open(of: { opensWhole: boolean; came?: Awaited<ReturnType<AdjustedOf>> }) {
  const asked: unknown[] = []
  const site = { isUnsought: false }
  let answerSimple: ((worth: CopiedWorth) => void) | null = null
  const worthOf = vi.fn<WorthOf>(
    (_text, _signal, tell) =>
      new Promise((done) => {
        answerSimple = (worth) => {
          tell(worth)
          done()
        }
      })
  )
  const coming = { soon: Promise.resolve(), done: Promise.resolve() }
  const desk = createCopiedItemDesk({
    judge: () => new Promise(() => {}),
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    asksWorth: () => !site.isUnsought,
    isUnsought: () => site.isUnsought,
    opensWhole: () => of.opensWhole,
    priceOf: () => null,
    priceOfStack: () => null,
    pricesComing: () => coming,
    worthOf,
    adjustedOf: async (_text, choice) => {
      asked.push(choice)
      return of.came === undefined ? NONE : of.came
    },
    changed: () => {}
  })
  return { desk, asked, worthOf, site, answer: (worth: CopiedWorth) => answerSimple!(worth) }
}

it.each([RING, UNIQUE])(
  'a copy makes one search, with all the lines, and no other',
  async (text) => {
    const { desk, asked, worthOf } = open({ opensWhole: true })
    desk.take(text)
    expect(desk.card()).toMatchObject({ whole: true })
    await settled()
    expect(asked).toEqual([EVERY_LINE])
    expect(worthOf).not.toHaveBeenCalled()
    expect(desk.card()).toMatchObject({ adjusted: { found: { total: 0 } } })
    // Opened again by the shortcut, it is still the search that was made.
    desk.wholeOf(desk.card()!.id)
    await settled()
    expect(asked).toHaveLength(1)
  }
)

it('the simple card stays as it was, and the shortcut searches its item once it is known', async () => {
  const { desk, asked, worthOf, answer } = open({ opensWhole: false })
  desk.take(RING)
  await settled()
  expect(desk.card()).not.toHaveProperty('whole')
  expect(worthOf).toHaveBeenCalledTimes(1)
  desk.wholeOf(desk.card()!.id)
  await settled()
  expect(asked).toEqual([])
  answer({ is: 'none', search })
  await settled()
  expect(asked).toEqual([EVERY_LINE])
})

it('what is not copied in the game opens nothing and asks nothing', async () => {
  const { desk, asked, worthOf } = open({ opensWhole: true })
  desk.take(RING, false)
  await settled()
  expect(desk.card()).not.toHaveProperty('whole')
  expect(asked).toEqual([])
  expect(worthOf).not.toHaveBeenCalled()
})

it('asks nothing while the person was not told of the site, and only then once they were', async () => {
  const { desk, asked, site } = open({ opensWhole: true })
  site.isUnsought = true
  desk.take(RING)
  await settled()
  expect(desk.card()).toMatchObject({ whole: true })
  expect(asked).toEqual([])
  site.isUnsought = false
  desk.askHeld()
  await settled()
  expect(asked).toEqual([EVERY_LINE])
})

it('an item the app knows no lines of goes to the simple card', async () => {
  const { desk, asked, worthOf } = open({ opensWhole: true, came: null })
  desk.take(RING)
  await settled()
  expect(asked).toHaveLength(1)
  expect(desk.card()).not.toHaveProperty('whole')
  expect(worthOf).toHaveBeenCalledTimes(1)
})
