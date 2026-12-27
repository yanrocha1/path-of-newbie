import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { watchCopies } from './copy-watch'

// Never the real clipboard: only what each test puts here.
vi.mock('electron', () => ({
  clipboard: {
    readText: () => {
      throw new Error('a test asked for the real clipboard')
    }
  }
}))

let count = 7
let text = 'what was there before'
const read = vi.fn(async () => text)
const copy = (next: string): void => {
  count += 1
  text = next
}
let isPrivate = false
const copies = { count: () => count, isPrivate: () => isPrivate, read }
const take = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  isPrivate = false
  read.mockClear()
  take.mockClear()
})
afterEach(() => vi.useRealTimers())

it('reads nothing until something new is copied', async () => {
  const stop = watchCopies(copies, take)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(read).not.toHaveBeenCalled()
  copy('one')
  await vi.advanceTimersByTimeAsync(5000)
  expect(read).toHaveBeenCalledOnce()
  expect(take.mock.calls).toEqual([['one']])
  // The same item again, after a while, is asked for again.
  copy('one')
  await vi.advanceTimersByTimeAsync(5000)
  expect(take).toHaveBeenCalledTimes(2)
  stop()
})

it('reads nothing more once stopped, and drops what was on its way', async () => {
  const stop = watchCopies(copies, take)
  let answer = (_text: string): void => {}
  read.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
  copy('late')
  await vi.advanceTimersByTimeAsync(1000)
  stop()
  answer('late')
  copy('later')
  await vi.advanceTimersByTimeAsync(5000)
  expect(read).toHaveBeenCalledOnce()
  expect(take).not.toHaveBeenCalled()
})

it('keeps to the newest when two are copied in a row', async () => {
  const stop = watchCopies(copies, take)
  let slow = (_text: string): void => {}
  read.mockImplementationOnce(() => new Promise((resolve) => (slow = resolve)))
  copy('first')
  await vi.advanceTimersByTimeAsync(400)
  copy('second')
  await vi.advanceTimersByTimeAsync(400)
  slow('first')
  await vi.advanceTimersByTimeAsync(0)
  expect(take.mock.calls).toEqual([['second']])
  stop()
})

it('tries again while the game still holds the copy, and never writes its text down', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const stop = watchCopies(copies, take)
  read.mockRejectedValueOnce(new Error('my secret words')).mockResolvedValueOnce('')
  copy('held')
  await vi.advanceTimersByTimeAsync(5000)
  expect(take.mock.calls).toEqual([['held']])
  expect(log).toHaveBeenCalledOnce()
  expect(JSON.stringify(log.mock.calls)).not.toContain('secret')
  stop()
  log.mockRestore()
})

it('never reads a copy marked as private, such as a password', async () => {
  const stop = watchCopies(copies, take)
  isPrivate = true
  copy('hunter2')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(read).not.toHaveBeenCalled()
  // The mark going away is not a new copy.
  isPrivate = false
  await vi.advanceTimersByTimeAsync(60_000)
  expect(read).not.toHaveBeenCalled()
  copy('an item')
  await vi.advanceTimersByTimeAsync(5000)
  expect(take.mock.calls).toEqual([['an item']])
  stop()
})

it('drops a copy whose mark comes while it is being read', async () => {
  const stop = watchCopies(copies, take)
  read.mockImplementationOnce(async () => {
    isPrivate = true
    return 'hunter2'
  })
  copy('hunter2')
  await vi.advanceTimersByTimeAsync(5000)
  expect(take).not.toHaveBeenCalled()
  stop()
})

it('notices a copy within a tenth of a second with the game in front, and as before without it', async () => {
  let isInFront = true
  const stop = watchCopies(copies, take, () => isInFront)
  await vi.advanceTimersByTimeAsync(1000)
  copy('in the game')
  await vi.advanceTimersByTimeAsync(100)
  expect(take).toHaveBeenCalledTimes(1)
  isInFront = false
  await vi.advanceTimersByTimeAsync(400)
  copy('elsewhere')
  await vi.advanceTimersByTimeAsync(100)
  expect(take).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(200)
  expect(take).toHaveBeenCalledTimes(2)
  stop()
})

it('is not late for the first copy after coming back to the game', async () => {
  let isInFront = false
  const stop = watchCopies(
    copies,
    take,
    () => isInFront,
    take,
    () => true,
    () => true
  )
  // Wherever between two looks the person comes back.
  for (let at = 0; at < 100; at += 7) {
    isInFront = false
    await vi.advanceTimersByTimeAsync(2500 + at)
    take.mockClear()
    isInFront = true
    copy(`item ${at}`)
    await vi.advanceTimersByTimeAsync(100)
    expect(take.mock.calls).toEqual([[`item ${at}`]])
  }
  stop()
})

it.each([20, 80, 150, 600])(
  'reads within a tenth of a second, or soon after, what was held for %i ms',
  async (held) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stop = watchCopies(copies, take, () => true)
    const from = performance.now()
    read.mockImplementation(async () => (performance.now() - from < held ? '' : text))
    copy('held')
    // Each wait is a little longer than the one before, never much more than what already passed.
    await vi.advanceTimersByTimeAsync(held + Math.max(100, held / 2))
    expect(take.mock.calls).toEqual([['held']])
    stop()
    read.mockImplementation(async () => text)
    log.mockRestore()
  }
)

it('gives up on a copy without words, such as a picture', async () => {
  const stop = watchCopies(copies, take)
  copy('')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(read).toHaveBeenCalledTimes(6)
  expect(take).not.toHaveBeenCalled()
  stop()
})

const twice = vi.fn()
const after = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

it.each([
  ['quickly', 200, 1, 1],
  ['at the end of the two seconds', 1900, 1, 1],
  ['too slowly', 2200, 2, 0]
])('the same item copied twice %s', async (_how, ms, taken, kept) => {
  twice.mockClear()
  const stop = watchCopies(copies, take, () => true, twice)
  copy('ring')
  await after(ms)
  copy('ring')
  await after(500)
  expect(take).toHaveBeenCalledTimes(taken)
  expect(twice).toHaveBeenCalledTimes(kept)
  stop()
})

it('takes two items in a row as two items, and one between them as the end of the first', async () => {
  twice.mockClear()
  const stop = watchCopies(copies, take, () => true, twice)
  for (const name of ['ring', 'belt', 'ring']) {
    copy(name)
    await after(200)
  }
  expect(take.mock.calls).toEqual([['ring'], ['belt'], ['ring']])
  expect(twice).not.toHaveBeenCalled()
  stop()
})

it('one copy that moves the number more than once is still one', async () => {
  twice.mockClear()
  const stop = watchCopies(copies, take, () => true, twice)
  copy('ring')
  await after(31)
  copy('ring')
  await after(31)
  copy('ring')
  await after(2500)
  expect(take).toHaveBeenCalledOnce()
  expect(twice).not.toHaveBeenCalled()
  stop()
})

it('the keys held down say nothing', async () => {
  twice.mockClear()
  const stop = watchCopies(copies, take, () => true, twice)
  copy('ring')
  await after(500)
  for (let at = 0; at < 40; at += 1) {
    copy('ring')
    await after(33)
  }
  await after(1000)
  expect(take).toHaveBeenCalledOnce()
  expect(twice).not.toHaveBeenCalled()
  stop()
})

it.each([2, 3, 5])('the keys held only until they repeat %i times say nothing', async (times) => {
  twice.mockClear()
  const stop = watchCopies(copies, take, () => true, twice)
  copy('ring')
  await after(500)
  for (let at = 0; at < times; at += 1) {
    copy('ring')
    await after(33)
  }
  await after(1000)
  expect(twice).not.toHaveBeenCalled()
  // Pressed twice for real after that, it is still heard.
  await after(2000)
  copy('belt')
  await after(300)
  copy('belt')
  await after(500)
  expect(twice.mock.calls).toEqual([['belt']])
  stop()
})

it('is not twice in a row with another copy between them, though that one was never read', async () => {
  twice.mockClear()
  const stop = watchCopies(copies, take, () => true, twice)
  copy('ring')
  await after(200)
  read.mockRejectedValueOnce(new Error('held by the game'))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  copy('belt')
  await after(200)
  copy('ring')
  await after(500)
  expect(twice).not.toHaveBeenCalled()
  stop()
  log.mockRestore()
})

it('goes no further with what is not wanted, which still comes between two copies of an item', async () => {
  twice.mockClear()
  const stop = watchCopies(
    copies,
    take,
    () => true,
    twice,
    (one) => one !== 'hunter2'
  )
  for (const one of ['ring', 'hunter2', 'hunter2', 'ring']) {
    copy(one)
    await after(200)
  }
  expect(take.mock.calls).toEqual([['ring'], ['ring']])
  expect(twice).not.toHaveBeenCalled()
  stop()
})
