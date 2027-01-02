import { beforeEach, expect, it, vi } from 'vitest'
import { withValueOf, type CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { CopiedWorth, TradeQuery } from '../../../shared/poe2/trade'
import { asTheAppSaysIt } from './adjusted-lines'
import type { AdjustedOf } from './asking-worth'
import { createCopiedItemDesk } from './copied-item-desk'

const item = (name: string): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`
const search: TradeQuery = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const range = (low: number): Extract<CopiedWorth, { is: 'range' }> => ({
  is: 'range',
  low,
  high: low + 1,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9,
  total: 20,
  at: 0,
  league: 'Pretend League',
  search
})
const CHOICE = [{ key: 'line # to maximum life', min: 40 }]
const CHOSE = [{ ...CHOICE[0]!, says: ['+55 to maximum Life'] }]

/** Each question waits here until the test answers it. */
let looked: ((worth: CopiedWorth) => void)[]
let asking: AbortSignal
let adjusted: {
  choice: unknown
  signal: AbortSignal
  say: Parameters<AdjustedOf>[3]
  answer: (came: Awaited<ReturnType<AdjustedOf>>) => void
}[]
let desk: ReturnType<typeof createCopiedItemDesk>
const shown = (): CopiedItemCard => desk.card()!
const copy = async (name: string): Promise<void> => {
  const before = looked.length
  desk.take(item(name))
  await vi.waitFor(() => expect(looked).toHaveLength(before + 1))
}
const press = (): Promise<void> => desk.adjust(shown().id, CHOICE)

beforeEach(() => {
  looked = []
  adjusted = []
  desk = createCopiedItemDesk({
    judge: () => new Promise(() => {}),
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    asksWorth: () => true,
    worthOf: (_text, signal, tell) =>
      new Promise(() => {
        asking = signal
        looked.push(tell)
      }),
    adjustedOf: (_text, choice, signal, say) =>
      new Promise((answer) => adjusted.push({ choice, signal, say, answer })),
    changed: () => {}
  })
})

it('is kept beside the value of the app, one press at a time, and goes without a search', async () => {
  await copy('Ring')
  // Not while the app still looks for its own.
  await press()
  expect(adjusted).toEqual([])
  looked[0]!(range(1))
  const pressed = [press(), press()]
  expect(adjusted.map(({ choice }) => choice)).toEqual([CHOICE])
  adjusted[0]!.say({ is: 'queued', until: 9 })
  expect(shown().adjusted).toEqual({ now: { is: 'queued', until: 9 } })
  adjusted[0]!.answer({ worth: range(5), chose: CHOSE, total: 0, ads: [] })
  await Promise.all(pressed)
  expect(shown()).toMatchObject({
    worth: { low: 1 },
    adjusted: { found: { worth: { low: 5 }, chose: CHOSE } }
  })
  // A refusal says why, and what was found stays.
  const again = press()
  adjusted[1]!.answer({ is: 'wait', until: 9 })
  await again
  expect(shown().adjusted).toMatchObject({
    now: { is: 'wait', until: 9 },
    found: { worth: { low: 5 } }
  })
  desk.dropAdjusted(shown().id)
  expect(shown()).toMatchObject({ worth: { low: 1 } })
  expect(shown().adjusted).toBeUndefined()
  expect([looked.length, adjusted.length]).toEqual([1, 2])
})

it('leaves the value of the app getting better beside it', async () => {
  await copy('Ring')
  looked[0]!({ ...range(3), atLeast: true, trust: 'low', why: 'one-search' })
  const pressed = press()
  adjusted[0]!.answer({ worth: range(5), chose: CHOSE, total: 0, ads: [] })
  await pressed
  desk.dropAdjusted(shown().id)
  expect(asking.aborted).toBe(false)
  looked[0]!(range(6))
  expect(shown()).toMatchObject({ worth: { low: 6 } })
})

it('is never over the game nor among the last values', async () => {
  await copy('Ring')
  looked[0]!(range(1))
  const pressed = press()
  adjusted[0]!.answer({ worth: range(5), chose: CHOSE, total: 0, ads: [] })
  await pressed
  expect(shown().adjusted).toBeDefined()
  expect(asTheAppSaysIt(shown())).toMatchObject({ worth: { low: 1 } })
  expect(asTheAppSaysIt(shown())).not.toHaveProperty('adjusted')
  const [kept] = withValueOf([], shown(), 0)
  expect(kept!.card).toMatchObject({ worth: { low: 1 } })
  expect(kept!.card).not.toHaveProperty('adjusted')
})

it('is let go with the item left behind, or once the site is not asked', async () => {
  await copy('Ring')
  looked[0]!(range(1))
  const first = press()
  await copy('Other')
  expect(adjusted[0]!.signal.aborted).toBe(true)
  adjusted[0]!.answer({ worth: range(5), chose: CHOSE, total: 0, ads: [] })
  await first
  expect(shown().adjusted).toBeUndefined()
  looked[1]!(range(2))
  const second = press()
  desk.forgetWorth()
  expect(adjusted[1]!.signal.aborted).toBe(true)
  adjusted[1]!.answer({ worth: range(5), chose: CHOSE, total: 0, ads: [] })
  await second
  expect(shown().adjusted).toBeUndefined()
})
