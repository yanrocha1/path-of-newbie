import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanNews, PlanRequest, PlanState } from '../../../shared/poe2/plan'
import { Poe2BuildStore } from '../build/build-store'
import { SwapDesk } from '../swap/swap-desk'
import {
  PRETEND_SUPPORTS,
  PRETEND_TREE,
  PRETEND_XML,
  pretendEngine
} from '../swap/swap-pretend.test-support'
import { PlanDesk } from './plan-desk'
import type { PlanEngine } from './plan-engine'
import { pretendPlanEngine } from './plan-pretend.test-support'

const REQUEST: PlanRequest = {
  id: 'local:chat/answer-1',
  wanted: { kind: 'plan', goal: 'both', anoint: false }
}
const { id } = REQUEST
const inChat = (chat: string): PlanRequest => ({ ...REQUEST, id: `local:${chat}/answer-1` })

let folder: string
let store: Poe2BuildStore
let swaps: SwapDesk
let desk: PlanDesk
let news: PlanNews[]

/** As the app opens, on what is on the disk. */
function open(change?: Partial<PlanEngine>): void {
  store = new Poe2BuildStore({ userDataDir: folder })
  swaps = new SwapDesk({
    store,
    engine: pretendEngine(),
    readSupports: async () => PRETEND_SUPPORTS,
    readTree: async () => PRETEND_TREE
  })
  news = []
  desk = new PlanDesk({
    store,
    swaps,
    engine: pretendPlanEngine(change),
    onChanged: (one) => news.push(one)
  })
}
const saved = async (): Promise<string> =>
  (await new Poe2BuildStore({ userDataDir: folder }).getCurrentXml()) ?? ''
const ended = (): Promise<PlanState> =>
  vi.waitFor(() => {
    const last = news.at(-1)?.state
    if (!last || last.status === 'working') {
      throw new Error('still working')
    }
    return last
  }, 15_000)
async function plan(): Promise<PlanState & { status: 'ready' }> {
  await desk.start(REQUEST)
  const state = await ended()
  if (state.status !== 'ready') {
    throw new Error(`no plan: ${JSON.stringify(state)}`)
  }
  return state
}

/** A search that waits, as the real one does for minutes. */
function waiting(): { engine: Partial<PlanEngine>; signal: () => AbortSignal | undefined } {
  let signal: AbortSignal | undefined
  return {
    engine: {
      search: (_wanted, given) => {
        signal = given
        return new Promise(() => undefined)
      }
    },
    signal: () => signal
  }
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-plan-'))
  open()
  await store.importText(PRETEND_XML, 'mine.xml')
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(folder, { recursive: true, force: true })
})

describe('the steps of a plan', () => {
  it('come one at a time, and each undo gives back only the last', async () => {
    const { steps, taken, hidden } = await plan()
    // The item gives one thousandth more: too little for a step of its own.
    expect([steps.length, taken, hidden]).toEqual([3, 0, 1])
    expect(steps.map(({ kind, points }) => [kind, points?.spent, points?.back])).toEqual([
      ['step', undefined, undefined],
      ['step', 2, 1],
      ['step', 1, 0]
    ])
    const texts = [await saved()]
    for (const step of [1, 2, 3]) {
      expect(await desk.accept(id, step)).toMatchObject({ refused: null, state: { taken: step } })
      texts.push(await saved())
    }
    expect(new Set(texts).size).toBe(4)
    expect(texts[3]).toContain('nodes="1,2,3,4,6,7,8"')
    expect(await desk.undo(id, 1)).toMatchObject({ refused: 'stale', state: { taken: 3 } })
    for (const step of [3, 2, 1]) {
      expect(await desk.undo(id, step)).toMatchObject({
        refused: null,
        state: { taken: step - 1, place: 'here' }
      })
      expect(await saved()).toBe(texts[step - 1])
    }
    expect(await saved()).toBe(PRETEND_XML)
  })

  it('neither skip nor repeat one when the button is pressed twice', async () => {
    await plan()
    const [first, second] = await Promise.all([desk.accept(id, 1), desk.accept(id, 1)])
    expect([first.refused, second.refused].filter((one) => one === null)).toHaveLength(1)
    expect(await desk.get(id)).toMatchObject({ taken: 1 })
    expect((await desk.accept(id, 3)).refused).toBe('stale')
  })

  it('go on from where they were after the app closes at any moment', async () => {
    await plan()
    await desk.accept(id, 1)
    const one = await saved()
    open()
    expect(await desk.get(id)).toMatchObject({ status: 'ready', taken: 1, place: 'here' })
    // The way back is written first: a stop before the build itself leaves the step still to take.
    const build = path.join(folder, 'poe2-build.json')
    const before = await readFile(build, 'utf8')
    await desk.accept(id, 2)
    await writeFile(build, before)
    open()
    expect(await saved()).toBe(one)
    expect(await desk.get(id)).toMatchObject({ taken: 1, place: 'here', canUndo: true })
    expect(await desk.accept(id, 2)).toMatchObject({ refused: null, state: { taken: 2 } })
    open()
    await desk.undo(id, 2)
    await desk.undo(id, 1)
    expect(await saved()).toBe(PRETEND_XML)
  })

  it('leave no half-saved copy of the build once the app opens again', async () => {
    await plan()
    const draft = 'poe2-build-plans.json.tmp'
    await writeFile(path.join(folder, draft), PRETEND_XML)
    open()
    expect(await desk.get(id)).toMatchObject({ status: 'ready', taken: 0 })
    expect(await readdir(folder)).not.toContain(draft)
  })

  it('tell the mana cost of the skill that has the new support', async () => {
    expect((await plan()).steps[0]?.manaCosts).toEqual([{ skill: 'Contagion', by: 0 }])
    const { write } = pretendPlanEngine()
    open({
      write: async (...input) => {
        const step = await write(...input)
        return 'reason' in step ? step : { ...step, manaCosts: new Map([[1, 0.3]]) }
      }
    })
    expect((await plan()).steps[0]?.manaCosts).toEqual([{ skill: 'Contagion', by: 0.3 }])
  })

  it('wait while a newer swap is in the build, and go on without it', async () => {
    await plan()
    await desk.accept(id, 1)
    const swap = { id: 'local:chat/answer-2', itemText: null, attribute: null, calculate: true }
    await swaps.check({ ...swap, suggestion: { kind: 'point', remove: ['Old Leaf'] } })
    expect(await swaps.accept(swap.id)).toMatchObject({ status: 'accepted' })
    expect(await desk.get(id)).toMatchObject({ taken: 1, place: 'newer-first' })
    expect((await desk.accept(id, 2)).refused).toBe('stale')
    expect((await desk.undo(id, 1)).refused).toBe('stale')
    await swaps.undo(swap.id)
    expect(await desk.get(id)).toMatchObject({ taken: 1, place: 'here' })
  })

  it('stay with the build they are for', async () => {
    await plan()
    await store.importText(PRETEND_XML.replace('level="42"', 'level="43"'), 'other.xml')
    expect(await desk.get(id)).toMatchObject({ place: 'other-build', taken: 0 })
    expect((await desk.accept(id, 1)).refused).toBe('stale')
    // Without that one, the build of the plan is back on the screens.
    await store.clear()
    expect(await desk.get(id)).toMatchObject({ place: 'here', taken: 0 })
    // A stop while saving leaves these, each with a whole build in it.
    const left = ['poe2-build', 'poe2-build-plans', 'poe2-build-swaps'].map(
      (name) => `${name}.json.tmp`
    )
    await Promise.all(left.map((name) => writeFile(path.join(folder, name), PRETEND_XML)))
    await store.clear()
    await vi.waitFor(
      async () =>
        expect((await readdir(folder)).filter((name) => /^poe2-build[.-]/.test(name))).toEqual([]),
      15_000
    )
    expect(await desk.get(id)).toEqual({ status: 'none' })
  })
})

describe('the plans of other conversations', () => {
  const until = (chat: string, status: PlanState['status']): Promise<void> =>
    vi.waitFor(async () => expect((await desk.get(inChat(chat).id)).status).toBe(status), 15_000)

  it('never take the place of one with a step in the build', async () => {
    await plan()
    await desk.accept(id, 1)
    await desk.accept(id, 2)
    for (const chat of ['a', 'b', 'c', 'd']) {
      await desk.start(inChat(chat))
      await until(chat, 'ready')
    }
    // The four are of the build of now, so only the latest three stay besides the one in use.
    expect(await desk.get(inChat('a').id)).toEqual({ status: 'none' })
    open()
    expect(await desk.get(id)).toMatchObject({ taken: 2, place: 'here', canUndo: true })
    await desk.undo(id, 2)
    expect(await desk.undo(id, 1)).toMatchObject({ refused: null, state: { taken: 0 } })
    expect(await saved()).toBe(PRETEND_XML)
  })

  it('stopped, go before one that is ready', async () => {
    await plan()
    open(waiting().engine)
    for (const chat of ['a', 'b', 'c', 'd']) {
      await desk.start(inChat(chat))
      await desk.cancel(inChat(chat).id)
    }
    open()
    expect(await desk.get(id)).toMatchObject({ status: 'ready', taken: 0, place: 'here' })
    expect(await desk.get(inChat('d').id)).toEqual({ status: 'stopped', reason: 'cancelled' })
    expect(await desk.get(inChat('a').id)).toEqual({ status: 'none' })
  })

  it('leave one that is being accepted at that very moment', async () => {
    await plan()
    for (const chat of ['a', 'b']) {
      await desk.start(inChat(chat))
      await until(chat, 'ready')
    }
    const take = swaps.take.bind(swaps)
    let go = (): void => undefined
    const asked = new Promise<void>((resolve) => {
      vi.spyOn(swaps, 'take').mockImplementation(async (...input) => {
        resolve()
        await new Promise<void>((done) => {
          go = done
        })
        return take(...input)
      })
    })
    const accepted = desk.accept(id, 1)
    await asked
    await desk.start(inChat('c'))
    await until('c', 'ready')
    go()
    expect(await accepted).toMatchObject({ refused: null, state: { taken: 1, canUndo: true } })
  })
})

describe('a search without a plan', () => {
  it('stops at once when cancelled, and may begin again', async () => {
    const search = waiting()
    open(search.engine)
    expect(await desk.start(REQUEST)).toMatchObject({ status: 'working', stage: 'searching' })
    expect(await desk.cancel(id)).toEqual({ status: 'stopped', reason: 'cancelled' })
    expect(search.signal()?.aborted).toBe(true)
    expect(await desk.start(REQUEST)).toMatchObject({ status: 'working' })
  })

  it('stops when the build becomes another', async () => {
    const search = waiting()
    open(search.engine)
    await desk.start(REQUEST)
    await store.importText(PRETEND_XML.replace('level="42"', 'level="43"'), 'other.xml')
    expect(await ended()).toEqual({ status: 'stopped', reason: 'build-changed' })
    expect(search.signal()?.aborted).toBe(true)
  })

  it('says it was interrupted when the app closed in the middle', async () => {
    open(waiting().engine)
    await desk.start(REQUEST)
    await vi.waitFor(
      async () => expect(await readdir(folder)).toContain('poe2-build-plans.json'),
      15_000
    )
    open()
    expect(await desk.get(id)).toEqual({ status: 'stopped', reason: 'interrupted' })
  })

  it('says the same when the app closed as usual, and its engine broke first', async () => {
    let broken = (_error: Error): void => undefined
    open({
      search: () =>
        new Promise((_resolve, reject) => {
          broken = reject
        })
    })
    await desk.start(REQUEST)
    await vi.waitFor(
      async () => expect(await readdir(folder)).toContain('poe2-build-plans.json'),
      15_000
    )
    const file = path.join(folder, 'poe2-build-plans.json')
    const before = await readFile(file, 'utf8')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    desk.close()
    broken(new Error('the engine closed'))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(await readFile(file, 'utf8')).toBe(before)
    open()
    expect(await desk.get(id)).toEqual({ status: 'stopped', reason: 'interrupted' })
  })

  it.each([
    [
      'engine-error',
      {
        search: async () => {
          throw new Error('the search broke')
        }
      }
    ],
    [
      'low-memory',
      { search: async () => ({ status: 'not-calculated', reason: 'low-memory' }) as const }
    ],
    [
      'nothing-better',
      { split: async () => ({ status: 'calculated', phaseKey: '', values: [] }) as const }
    ],
    ['build-changed', { numbers: async () => ({ reason: 'stale' }) as const }]
  ] satisfies [string, Partial<PlanEngine>][])(
    'says %s, and the build stays',
    async (reason, change) => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      open(change)
      await desk.start(REQUEST)
      expect(await ended()).toEqual({ status: 'stopped', reason })
      expect(await saved()).toBe(PRETEND_XML)
    }
  )

  it('shows only the steps that read the same from their own text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { write } = pretendPlanEngine()
    let written = 0
    open({
      write: async (...input) => {
        const step = await write(...input)
        written += 1
        return written < 2 || 'reason' in step
          ? step
          : {
              ...step,
              after: {
                ...step.after,
                watched: { ...step.after.watched, now: { ...step.after.watched.now, damage: 1 } }
              }
            }
      }
    })
    expect((await plan()).steps).toHaveLength(1)
  })
})
