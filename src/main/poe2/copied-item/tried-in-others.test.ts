import { afterEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard, CopiedServes } from '../../../shared/poe2/copied-item'
import { createCopiedItemDesk } from './copied-item-desk'
import type { JudgedCopy } from './copied-result'

const LICH = { className: 'lich', isAnother: false } as const
const SERVES: CopiedServes = { ...LICH, gain: { what: 'damage', percent: 12 }, ready: true }
const wand = (name: string): string =>
  `Item Class: Wands\nRarity: Rare\n${name}\nBone Wand\n--------\nRequires: Level 60\n--------\n+4 to Level of all Chaos Spell Skills`

type Asked = {
  text: string
  signal: AbortSignal
  isInARow: boolean
  answer: (serves: CopiedServes | null) => void
}

/** The whole desk of the copied item; only the engine is not there. */
function deskWith(answers: Record<string, 'better' | 'not-better'> = {}) {
  const asked: Asked[] = []
  const shown: (CopiedItemCard | null)[] = []
  const late: CopiedItemCard[] = []
  const desk = createCopiedItemDesk({
    judge: async (text): Promise<JudgedCopy> => ({
      reading: {
        status: 'calculated',
        phaseKey: '',
        values: {
          judged: {
            answer: answers[text.split('\n')[2]!] ?? 'not-better',
            reason: null,
            facts: null,
            unread: [],
            minion: false,
            places: [],
            withRunes: null
          },
          numbers: null,
          also: null
        }
      },
      kept: [{ slot: 'Weapon 1', name: 'Mine', kind: 'wand' }]
    }),
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    wear: async () => ({
      is: 'kept',
      slot: 'Weapon 1',
      instead: [],
      already: false,
      character: null
    }),
    others: {
      among: async () => [LICH],
      find: (text, { signal, isInARow }) =>
        new Promise((answer) => {
          asked.push({ text, signal, isInARow, answer })
          signal.addEventListener('abort', () => answer(null))
        })
    },
    servesLate: (card) => void late.push(card),
    changed: () => void shown.push(desk.card())
  })
  return { desk, asked, shown, late }
}
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5))
const nameOf = ({ text }: Pick<Asked, 'text'>): string => text.split('\n')[2]!

afterEach(() => vi.restoreAllMocks())

it('answers first, with the room of the line, and adds it to the same card later', async () => {
  const { desk, asked, shown } = deskWith()
  desk.take(wand('Doom Song'))
  await settled()
  const answered = desk.card()!
  expect(answered).toMatchObject({ result: { answer: 'not-better' }, among: [LICH] })
  expect(answered.serves).toBeUndefined()
  // No card said it was being tried before it had its answer.
  expect(shown.filter((one) => one?.among && !one.result)).toEqual([])
  asked[0]!.answer(SERVES)
  await settled()
  expect(desk.card()).toEqual({ ...answered, serves: SERVES })
})

it('tries nothing that the person in play will use, or already uses', async () => {
  const { desk, asked } = deskWith({ 'Good Song': 'better' })
  desk.take(wand('Good Song'))
  await settled()
  expect(desk.card()?.result?.answer).toBe('better')
  expect(desk.card()).not.toHaveProperty('among')
  expect(asked).toEqual([])
  desk.take(wand('Doom Song'))
  await settled()
  await desk.wearing(wand('Doom Song'))
  expect(asked[0]!.signal.aborted).toBe(true)
  asked[0]!.answer(SERVES)
  await settled()
  expect(desk.card()).not.toHaveProperty('serves')
})

it('tells of a card that is gone without bringing it back', async () => {
  const { desk, asked, late } = deskWith()
  desk.take(wand('Doom Song'))
  await settled()
  const { id } = desk.card()!
  desk.dismiss(id)
  asked[0]!.answer(SERVES)
  await settled()
  expect(desk.card()).toBeNull()
  expect(late).toMatchObject([{ id, serves: SERVES, result: { answer: 'not-better' } }])
})

it('tries the last one copied first, then the ones it took the place of, and lets the oldest go', async () => {
  const { desk, asked, late } = deskWith()
  for (const name of ['One', 'Two', 'Three', 'Four', 'Five']) {
    desk.take(wand(name))
    await settled()
  }
  // Each one made room for the next, before it was answered.
  expect(asked.map(nameOf)).toEqual(['One', 'Two', 'Three', 'Four', 'Five'])
  expect(asked.map(({ signal }) => signal.aborted)).toEqual([true, true, true, true, false])
  asked[4]!.answer(null)
  await settled()
  asked[5]!.answer(SERVES)
  await settled()
  asked[6]!.answer(null)
  await settled()
  expect(asked.slice(5).map(nameOf)).toEqual(['Four', 'Three'])
  expect(late.map(({ head }) => head.name)).toEqual(['Four'])
})

it('says when the person copies one after the other', async () => {
  const { desk, asked } = deskWith()
  const clock = vi.spyOn(performance, 'now')
  for (const [at, name] of [
    [100_000, 'One'],
    [103_000, 'Two'],
    [108_000, 'Three']
  ] as const) {
    clock.mockReturnValue(at)
    desk.take(wand(name))
    await settled()
  }
  expect(asked.map(({ isInARow }) => isInARow)).toEqual([false, true, false])
})

it('stops with everything forgotten or turned off', async () => {
  const { desk, asked, late } = deskWith()
  desk.take(wand('One'))
  await settled()
  desk.take(wand('Two'))
  await settled()
  desk.clear()
  asked[1]!.answer(SERVES)
  await settled()
  expect(asked.map(nameOf)).toEqual(['One', 'Two'])
  expect(asked[1]!.signal.aborted).toBe(true)
  expect(late).toEqual([])
})
