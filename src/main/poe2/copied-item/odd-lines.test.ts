import { expect, it, vi } from 'vitest'
import { HERALD, WITH_ODD_LINE } from '../live/own-jewels.test-support'
import { unknownIn } from '../item-language'
import { createCopiedItemDesk } from './copied-item-desk'
import { notedOf } from './noted-copy'

const copiedTwice = async (text: string, lines = unknownIn) => {
  const wear = vi.fn(async () => ({ is: 'not-kept', why: 'which-socket' }) as const)
  const desk = createCopiedItemDesk({
    judge: async () => ({ reading: { status: 'not-calculated', reason: 'engine-error' } }),
    build: async () => null,
    inEnglish: async (english) => ({ text: english, missed: [] }),
    unknownIn: lines,
    wear,
    changed: () => {}
  })
  desk.take(text)
  await desk.wearing(text)
  const [[, , , isAllRead]] = wear.mock.calls as unknown as [[string, unknown, unknown, boolean]]
  return { isAllRead, card: desk.card()! }
}

it('says of a jewel in English, as soon as it is copied, that one line is of no sentence', async () => {
  expect((await copiedTwice(HERALD)).isAllRead).toBe(true)
  const { isAllRead, card } = await copiedTwice(WITH_ODD_LINE)
  expect([isAllRead, card.hasOddLines]).toEqual([false, true])
  // The list has it too, where the same button is.
  expect(notedOf({}, card)?.hasOddLines).toBe(true)
  expect(notedOf({ hasOddLines: true }, card)).toBeNull()
})

it('asks where the jewel is when its lines could not be looked up', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const broken = (): Promise<never> => Promise.reject(new Error('no file'))
  expect((await copiedTwice(HERALD, broken)).isAllRead).toBe(false)
})
