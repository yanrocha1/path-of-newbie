import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LATE_MS } from '../build/late'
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

afterEach(() => {
  vi.useRealTimers()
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

it('goes on to the pieces of another build while the last question never comes back', async () => {
  measureInTurn([piece('old')])
  measureInTurn([piece('new')])
  await new Promise((resolve) => setTimeout(resolve))
  expect(asked).toEqual(['old', 'new'])
  await answer('new')
  expect([...useMeasured.getState().kept.keys()]).toEqual(['new'])
})

it('stops waiting for an answer in the end, says so, and still takes it later', async () => {
  vi.useFakeTimers()
  measureInTurn([piece('a'), piece('b')])
  await vi.advanceTimersByTimeAsync(LATE_MS)
  expect(asked).toEqual(['a', 'b'])
  expect(useMeasured.getState().kept.get('a')?.said).toBe('unknown')
  answers.get('a')!(answered)
  answers.get('b')!(answered)
  await vi.advanceTimersByTimeAsync(0)
  expect(useMeasured.getState().kept.get('a')?.said).toEqual(GOOD)
})

it('does not wait for ever for the piece the person opened', async () => {
  vi.useFakeTimers()
  goesFirst(new Promise(() => {}))
  measureInTurn([piece('a')])
  await vi.advanceTimersByTimeAsync(LATE_MS - 1)
  expect(asked).toEqual([])
  await vi.advanceTimersByTimeAsync(1)
  expect(asked).toEqual(['a'])
  answers.get('a')!(answered)
  await vi.advanceTimersByTimeAsync(0)
})
