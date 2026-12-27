import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it, vi } from 'vitest'
import { claudeChat, likes } from './testing/claude-chat.test-fixture'

const ROUNDS = 40
/** Only one that never ends takes this long: a busy Windows PC needs up to 8 s for a full round. */
const NEVER_MS = 40_000

let chat: Awaited<ReturnType<typeof claudeChat>> | undefined
afterEach(async () => {
  await chat?.at.dispose()
  chat = undefined
  vi.restoreAllMocks()
})

const inTime = (calls: Promise<unknown>[]): Promise<boolean> =>
  Promise.race([Promise.all(calls).then(() => true), delay(NEVER_MS).then(() => false)])

/** One conversation, many rounds of messages. The same draws for the same seed. */
async function play(seed: number): Promise<void> {
  const drawn = likes(seed)
  const { some, chance } = drawn
  chat = await claudeChat(drawn, async () => {
    await delay(some(2))
    if (chance(25)) {
      throw new Error('a file of the app is held')
    }
    return null
  })
  const { at, answered, crash, ends } = chat
  for (let round = 1; round <= ROUNDS; round += 1) {
    const did: string[] = []
    const calls: Promise<unknown>[] = []
    const steps = 3 + Math.floor(some(9))
    for (let step = 0; step < steps; step += 1) {
      await delay(some(chance(2) ? 1 : 9))
      if (chance(6)) {
        did.push('stop')
        calls.push(at.stop())
      } else if (chance(20)) {
        did.push('crash')
        crash()
      } else {
        const text = `m${round}.${step}`
        did.push(text)
        calls.push(at.send(text, chance(3) ? 'queue-if-active' : undefined).result)
      }
    }
    const say = `seed ${seed}: ${did.join(' ')}`
    expect(await inTime(calls), `${say}: a call never came back`).toBe(true)
    expect(await ends(NEVER_MS), say).toEqual([])
    if (await at.queuePause()) {
      await at.resume()
      expect(await ends(NEVER_MS), `${say}, then going on`).toEqual([])
    }
    expect(new Set(answered).size, `${say}: one was answered twice`).toBe(answered.length)
  }
}

it.each([1, 2, 3, 4, 5, 6])(
  'never leaves a message waiting for nothing, however they are sent, stopped and cut (%i)',
  async (seed) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await play(seed)
  },
  240_000
)

it('a message the app fails to hand over is shown as not sent, and the ones behind it are answered', async () => {
  const failing = Promise.withResolvers<null>()
  const plan = vi.fn(async (): Promise<null> => null).mockReturnValueOnce(failing.promise)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  chat = await claudeChat(likes(1), plan)
  const { at, answered, ends } = chat
  const sent = ['one', 'two', 'three'].map((text) => at.send(text))
  await vi.waitFor(() => expect(plan).toHaveBeenCalled())
  failing.reject(new Error('a file of the app is held'))
  expect(await inTime(sent.map(({ result }) => result))).toBe(true)
  expect(await ends(NEVER_MS)).toEqual([])
  expect((await at.submission(sent[0]!.id))?.dispatchState).toBe('rejected')
  expect(answered.toSorted()).toEqual(['three', 'two'])
}, 120_000)
