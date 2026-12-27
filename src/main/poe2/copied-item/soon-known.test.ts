import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { withValueOf, type CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { JewelSlot, WornPiece } from '../../../shared/poe2/live'
import { createCopiedItemDesk } from './copied-item-desk'
import type { JudgedCopy } from './copied-result'
import { soonKnown } from './soon-known'

const item = (itemClass: string, name: string, base: string, ...mods: string[]): string =>
  [`Item Class: ${itemClass}`, 'Rarity: Rare', name, base, '--------', 'Item Level: 80']
    .concat('--------', mods)
    .join('\n')
const RING = item(
  'Rings',
  'New Loop',
  'Ruby Ring',
  '+80 to maximum Life',
  '+30% to Cold Resistance'
)
const ring = (slot: 'Ring 1' | 'Ring 2', name: string): WornPiece => ({
  slot,
  text: item('Rings', name, 'Iron Ring', '+10 to maximum Life')
})
const GIVES = [
  { is: 'gives', what: 'life', amount: 80, percent: false, wanted: false, goal: null },
  { is: 'gives', what: 'cold', amount: 30, percent: true, wanted: false, goal: null }
]
const IDENTICAL: JudgedCopy = { reading: null, worn: 'Ring 1' }

let worn: readonly WornPiece[]
let answer: (judged: JudgedCopy) => void
const shown: (CopiedItemCard | null)[] = []
const open = () => {
  const desk = createCopiedItemDesk({
    judge: () => new Promise((resolve) => (answer = resolve)),
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    soon: async (text, head) => soonKnown(text, head, worn),
    changed: () => shown.push(desk.card())
  })
  return desk
}
const after = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  shown.length = 0
  worn = [ring('Ring 1', 'Old Loop')]
})
afterEach(() => vi.useRealTimers())

it('says what is sure of an item that takes long, and only the answer once it is there', async () => {
  const desk = open()
  desk.take(RING)
  await after(300)
  expect(desk.card()).toMatchObject({ result: null })
  expect(desk.card()).not.toHaveProperty('soon')
  await after(200)
  expect(desk.card()).toMatchObject({
    result: null,
    soon: { against: 'Old Loop, Iron Ring', gives: GIVES }
  })
  answer(IDENTICAL)
  await after(0)
  expect(desk.card()).toMatchObject({ result: { answer: 'same' } })
  expect(desk.card()).not.toHaveProperty('soon')
})

it('says nothing more of an item answered at once, nor of one another took the place of', async () => {
  const desk = open()
  desk.take(RING)
  answer(IDENTICAL)
  await after(1000)
  expect(shown.some((card) => card?.soon)).toBe(false)
  desk.take(RING)
  await after(300)
  desk.take(RING.replace('New Loop', 'Newer Loop'))
  await after(300)
  expect(desk.card()).toMatchObject({ head: { name: 'Newer Loop' } })
  expect(shown.some((card) => card?.soon)).toBe(false)
})

it('names no piece while it may be one or the other, or there is none', () => {
  const head = { kind: 'ring' } as const
  expect(soonKnown(RING, head, [])).toBeNull()
  expect(
    soonKnown(RING, head, [ring('Ring 1', 'Old Loop'), ring('Ring 2', 'Older Loop')])
  ).toBeNull()
  expect(soonKnown(RING, { kind: 'boots' }, worn)).toBeNull()
})

it('is not kept with the last values', async () => {
  const desk = open()
  desk.take(RING)
  await after(500)
  const card = desk.card()!
  expect(card.soon).toBeDefined()
  const price = {
    is: 'price',
    amount: 1,
    currency: 'exalted',
    uncertain: false,
    at: 0,
    league: 'Invented'
  } as const
  const [value] = withValueOf([], { ...card, price }, 1)
  expect(value?.card).not.toHaveProperty('soon')
})

it('names no jewel to compare with while a socket is empty', () => {
  const jewel = (name: string): string => item('Jewels', name, 'Ruby', '5% increased Damage')
  const mine: readonly WornPiece[] = [{ slot: 'Jewel 1', text: jewel('Grim Shard') }]
  const known = (sockets: readonly JewelSlot[]) =>
    soonKnown(jewel('New Star'), { kind: 'jewel' }, mine, sockets)
  expect(known(['Jewel 1', 'Jewel 2'])).toBeNull()
  expect(known(['Jewel 1'])?.against).toBe('Grim Shard, Ruby')
})
