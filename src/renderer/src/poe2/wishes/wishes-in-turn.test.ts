import { beforeEach, expect, it } from 'vitest'
import { goesFirst, measureInTurn, useMeasured, type ToMeasure } from './wishes-in-turn'

const GOOD = { status: 'good', wishes: [], own: null } as const
type Reading = Awaited<ReturnType<ToMeasure['ask']>>
const answered = { status: 'calculated', phaseKey: '', values: GOOD } as unknown as Reading
const cancelled = { status: 'not-calculated', reason: 'cancelled' } as Reading

const asked: string[] = []
const answers = new Map<string, (reading: Reading) => void>()
const piece = (key: string, isCurrent = (): boolean => true): ToMeasure => ({
  key,
  who: '42',
  isCurrent,
  ask: () => {
    asked.push(key)
    return new Promise((resolve) => answers.set(key, resolve))
  }
})
const answer = async (key: string, reading = answered): Promise<void> => {
  answers.get(key)!(reading)
  await new Promise((resolve) => setTimeout(resolve))
}

beforeEach(() => {
  asked.length = 0
  answers.clear()
  useMeasured.setState({ kept: new Map() })
})

it('measures one piece at a time and never the same one twice', async () => {
  measureInTurn([piece('a'), piece('b')])
  expect(asked).toEqual(['a'])
  await answer('a')
  expect(asked).toEqual(['a', 'b'])
  await answer('b')
  measureInTurn([piece('a'), piece('b')])
  expect(asked).toEqual(['a', 'b'])
  expect(useMeasured.getState().kept.get('b')?.said).toEqual(GOOD)
})

it('waits for the piece the person opened, then asks again for the one main let go of', async () => {
  let opened = (): void => {}
  measureInTurn([piece('a')])
  goesFirst(new Promise<void>((resolve) => (opened = resolve)))
  await answer('a', cancelled)
  expect(asked).toEqual(['a'])
  opened()
  await new Promise((resolve) => setTimeout(resolve))
  expect(asked).toEqual(['a', 'a'])
  await answer('a')
  expect(useMeasured.getState().kept.get('a')?.said).toEqual(GOOD)
})

it('keeps no answer about pieces the person no longer wears', async () => {
  let isWorn = true
  measureInTurn([piece('a', () => isWorn)])
  isWorn = false
  await answer('a')
  expect(useMeasured.getState().kept.size).toBe(0)
})
