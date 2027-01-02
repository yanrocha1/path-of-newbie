import { afterEach, expect, it, vi } from 'vitest'
import { Poe2EngineError } from '../../../shared/poe2/engine'
import { DressedEngine } from './pob-engine-dressed'
import { GAVE_WAY, type DressedBuild } from './pob-engine-loan'
import { EngineTurns } from './pob-engine-turns'

afterEach(() => vi.useRealTimers())

/** An engine that only counts how many times it was given a person. */
function dressedEngine() {
  let loaded: string | null = null
  const turns = new EngineTurns()
  const inEngine: string[] = []
  const opened: string[] = []
  const due = { is: false }
  /** What it was asked while a restart is left for later, and how many times it was cleaned. */
  const kept = { open: 0, reads: [] as boolean[], cleans: 0 }
  const engine = {
    getStatus: () => ({ running: true }),
    keepOpen: <T>(work: () => Promise<T>): Promise<T> => {
      kept.open += 1
      return work().finally(() => (kept.open -= 1))
    },
    isDue: () => due.is,
    renew: async () => {
      due.is = false
      opened.push('(renewed)')
    },
    clean: async () => void (kept.cleans += 1),
    loadBuild: async () => void opened.push('the build'),
    putAside: async () => void opened.push('(beside)'),
    takeBack: async () => opened.push('(back)') > 0,
    read: async (reading: (send: () => Promise<object>) => unknown) => {
      kept.reads.push(kept.open > 0)
      return reading(async () => ({}))
    }
  }
  const dressed = new DressedEngine({
    inTurn: (task, of) => turns.take(task, of),
    readyBuild: async () => ({ xml: '', fp: 'a', phase: {}, arrival: 1 }),
    canRunWorker: async () => true,
    isLatest: () => true,
    read: () => Promise.reject(new Error('not of the build')),
    engine: () => engine as never,
    loaded: () => loaded,
    setLoaded: (what) => (loaded = what)
  })
  const person = (key: string, base = key): DressedBuild<string> => ({
    key,
    base,
    phase: {},
    open: async () => void opened.push(base),
    dress: async () => {
      inEngine.push(key)
      return key
    }
  })
  return { dressed, person, inEngine, opened, due, kept, other: () => (loaded = 'a') }
}

const inTheGame: DressedBuild<string> = {
  key: 'me',
  base: 'me',
  phase: {},
  open: async () => {},
  dress: async () => 'me'
}

it('lets a copied item through a search about the same person without loading them again', async () => {
  const { dressed, person, inEngine, other } = dressedEngine()
  let copied: Promise<unknown> | null = null
  const order: string[] = []
  const reading = await dressed.readAs(person('me'), async (send) => {
    for (let at = 0; at < 4; at += 1) {
      await send({ op: 'recalc' })
      order.push('question')
      copied ??= dressed.borrowAs(
        person('me'),
        new AbortController().signal,
        async (_engine, who) => order.push(`copied for ${who}`)
      )
    }
    return 'found'
  })
  await copied
  expect(reading).toMatchObject({ status: 'calculated', values: 'found' })
  expect(order.indexOf('copied for me')).toBeLessThan(order.length - 1)
  expect(inEngine).toEqual(['me'])

  // Another piece on them, or somebody else in the engine meanwhile, is another load.
  const { signal } = new AbortController()
  await dressed.borrowAs(person('me with a ring'), signal, async () => null)
  other()
  await dressed.borrowAs(person('me with a ring'), signal, async () => null)
  expect(inEngine).toEqual(['me', 'me with a ring', 'me with a ring'])
})

const now = (): AbortSignal => new AbortController().signal

it('measures the item once more when the engine closed in the middle, and not when it refused', async () => {
  const fell = new Poe2EngineError('WORKER_CRASHED', 'closed')
  const refused = new Poe2EngineError('ENGINE_ERROR', 'no such tree')

  const copied = vi.fn(async () => 'measured').mockRejectedValueOnce(fell)
  expect(await dressedEngine().dressed.borrowAs(inTheGame, now(), copied)).toBe('measured')

  const listed = { ...inTheGame, dress: vi.fn(async () => 'me').mockRejectedValueOnce(fell) }
  expect(await dressedEngine().dressed.readAs(listed, async (send) => send({ op: 'gc' }))).toEqual(
    expect.objectContaining({ status: 'calculated' })
  )

  const never = vi.fn(() => Promise.reject(refused))
  expect(await dressedEngine().dressed.borrowAs(inTheGame, now(), never)).toEqual({
    reason: 'engine-error'
  })
  expect(never).toHaveBeenCalledTimes(1)
})

it('changes what is worn without loading the build again, and starts over when that fails', async () => {
  const { dressed, person, inEngine, opened, other } = dressedEngine()
  await dressed.borrowAs(person('me', 'build'), now(), async () => null)
  await dressed.borrowAs(person('me with a ring', 'build'), now(), async () => null)
  expect(opened).toEqual(['build'])
  const stuck = person('me with a belt', 'build')
  const dress = vi.fn(stuck.dress).mockRejectedValueOnce(new Error('half way'))
  expect(await dressed.borrowAs({ ...stuck, dress }, now(), async (_engine, who) => who)).toBe(
    'me with a belt'
  )
  expect(opened).toEqual(['build', 'build'])
  // Another points, or somebody else in the engine meanwhile.
  await dressed.borrowAs(person('me', 'other points'), now(), async () => null)
  other()
  await dressed.borrowAs(person('me again', 'other points'), now(), async () => null)
  expect(opened).toEqual(['build', 'build', 'other points', 'other points'])
  expect(inEngine.at(-1)).toBe('me again')
})

it('has the person there before the next item, as they are by then', async () => {
  const { dressed, person, inEngine } = dressedEngine()
  void dressed.prepare(person('with a ring'))
  await dressed.prepare(person('with a ring and a belt'))
  expect(inEngine).toEqual(['with a ring and a belt'])
  // Who already waits is not made to wait for the preparing too.
  const copied = dressed.borrowAs(person('with a hat'), now(), async (_engine, who) => who)
  void dressed.prepare(person('with a coat'))
  await dressed.borrowAs(person('with a hat'), now(), async () => null)
  expect(await copied).toBe('with a hat')
  expect(inEngine).toEqual(['with a ring and a belt', 'with a hat'])
})

it('lets a copied item go before what can wait, which begins again when nobody copies', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const order: string[] = []
  let copied: Promise<unknown> | null = null
  const numbers = dressed.borrowAside(async (_engine, _xml, isAwaited) => {
    order.push('begins')
    copied ??= dressed.borrowAs(person('me'), now(), async () => order.push('item'))
    await Promise.resolve()
    if (isAwaited()) {
      return GAVE_WAY
    }
    order.push('ends')
    return 'numbers'
  })
  await vi.advanceTimersByTimeAsync(7000)
  expect(order).toEqual(['begins', 'item'])
  await vi.advanceTimersByTimeAsync(1500)
  expect(await numbers).toBe('numbers')
  expect(order).toEqual(['begins', 'item', 'begins', 'ends'])
})

it('gives the numbers on the screen their turn before the rest, and after a copied item', async () => {
  const { dressed, person } = dressedEngine()
  const order: string[] = []
  let free = (): void => {}
  const busy = dressed.borrow(() => new Promise<void>((resolve) => (free = resolve)))
  const rest = [
    dressed.readAs(person('someone'), async (send) => {
      await send({ op: 'recalc' })
      order.push('filter')
    }),
    dressed.borrowAside(async () => order.push('aside')),
    dressed.borrowShown(async () => order.push('numbers'))
  ]
  await new Promise((resolve) => setTimeout(resolve, 20))
  const copied = dressed.borrowAs(person('me'), now(), async () => order.push('item'))
  free()
  await Promise.all([busy, copied, ...rest])
  expect(order.slice(0, 2)).toEqual(['item', 'numbers'])
}, 15_000)

it('completes the card of the copied item while the numbers on the screen wait for the copying', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  await dressed.borrowAs(person('me'), now(), async () => null)
  const order: string[] = []
  const patience = { since: performance.now(), isInARow: false, signal: now() }
  void dressed.borrowShown(async () => order.push('numbers'))
  void dressed.borrowAside(async () => order.push('card'), patience)
  await vi.advanceTimersByTimeAsync(1500)
  expect(order).toEqual(['card'])
  await vi.advanceTimersByTimeAsync(3000)
  expect(order).toEqual(['card', 'numbers'])
})

it('keeps what can wait for after the copying, however long that takes', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const copy = (): Promise<unknown> => dressed.borrowAs(person('me'), now(), async () => null)
  await copy()
  const done = vi.fn()
  void dressed
    .borrowAside(async (_engine, _xml, isAwaited) => (isAwaited() ? GAVE_WAY : 'numbers'))
    .then(done)
  for (let at = 0; at < 60; at += 1) {
    await vi.advanceTimersByTimeAsync(1000)
    await copy()
  }
  expect(done).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(4500)
  expect(done).toHaveBeenCalledExactlyOnceWith('numbers')
})

it('ends it at once when somebody asks, and in the end even for who never stops copying', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const copy = (): Promise<unknown> => dressed.borrowAs(person('me'), now(), async () => null)
  await copy()
  const asked = vi.fn()
  void dressed.borrowAside(async () => 'numbers').then(asked)
  await vi.advanceTimersByTimeAsync(500)
  expect(asked).not.toHaveBeenCalled()
  dressed.hurryAside()
  await vi.advanceTimersByTimeAsync(300)
  expect(asked).toHaveBeenCalledOnce()

  // Asked for right after the hurry, as the AI does.
  await copy()
  void dressed.borrowAside(async () => 'numbers').then(asked)
  for (let at = 0; at < 19; at += 1) {
    await vi.advanceTimersByTimeAsync(1000)
    await copy()
  }
  expect(asked).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(1500)
  expect(asked).toHaveBeenCalledTimes(2)
})

it('does not take a hurry of before for somebody waiting now', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const copy = (): Promise<unknown> => dressed.borrowAs(person('me'), now(), async () => null)
  dressed.hurryAside()
  await vi.advanceTimersByTimeAsync(10_000)
  await copy()
  const done = vi.fn()
  void dressed.borrowAside(async () => 'numbers').then(done)
  for (let at = 0; at < 30; at += 1) {
    await vi.advanceTimersByTimeAsync(1000)
    await copy()
  }
  expect(done).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(4500)
  expect(done).toHaveBeenCalledOnce()
})

it('lets what a screen asks for go before what can wait, and does not go in between', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const order: string[] = []
  let screen: Promise<unknown> | null = null
  const numbers = dressed.borrowAside(async (_engine, _xml, isAwaited) => {
    order.push('begins')
    screen ??= dressed.readAs(person('me'), async (send) => {
      for (const question of ['first', 'second', 'third']) {
        await send({ op: 'recalc' })
        order.push(question)
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      return 'found'
    })
    await Promise.resolve()
    return isAwaited() ? GAVE_WAY : order.push('ends')
  })
  await vi.advanceTimersByTimeAsync(400)
  expect(order).toEqual(['begins', 'first', 'second', 'third'])
  await vi.advanceTimersByTimeAsync(1000)
  await Promise.all([numbers, screen])
  expect(order).toEqual(['begins', 'first', 'second', 'third', 'begins', 'ends'])
})

it('keeps the person beside the build the screens ask about', async () => {
  const { dressed, person, opened } = dressedEngine()
  await dressed.borrowAs(person('me'), now(), async () => null)
  await dressed.openBuild('', 'a')
  await dressed.borrowAs(person('me'), now(), async () => null)
  expect(opened).toEqual(['me', '(beside)', 'the build', '(back)'])
  // Nobody is kept beside another build: it has another person.
  await dressed.openBuild('', 'b')
  expect(opened.slice(4)).toEqual(['the build'])
})

it('stops what can wait for a person who is another by now, and not for the same', async () => {
  vi.useFakeTimers()
  const { dressed, person, inEngine } = dressedEngine()
  await dressed.borrowAs(person('me'), now(), async () => null)
  const order: string[] = []
  const numbers = dressed.borrowAside(async (_engine, _xml, isAwaited) => {
    void dressed.prepare(person('me'))
    order.push(isAwaited() ? 'stops for the same' : 'goes on')
    void dressed.prepare(person('me with a level more'))
    return isAwaited() && order.length === 1 ? GAVE_WAY : [...inEngine]
  })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(await numbers).toEqual(['me', 'me with a level more'])
  expect(order[0]).toBe('goes on')
})

it('takes a copied item before all that still waits for its turn', async () => {
  const { dressed, person } = dressedEngine()
  const order: string[] = []
  const ask = (name: string): Promise<unknown> => dressed.borrow(async () => order.push(name))
  const all = [ask('begun'), ask('a screen'), ask('another screen')]
  all.push(dressed.borrowAs(person('me'), now(), async () => order.push('item')))
  await Promise.all(all)
  expect(order).toEqual(['begun', 'item', 'a screen', 'another screen'])
})

it('leaves the person in the engine when what can wait gives its turn to an item', async () => {
  vi.useFakeTimers()
  const { dressed, person, opened } = dressedEngine()
  // The item comes while the person is on their way in, and what can wait is next.
  let arrive = (): void => {}
  const me = person('me')
  const open = async (...asked: Parameters<typeof me.open>): Promise<void> => {
    await new Promise<void>((resolve) => (arrive = resolve))
    await me.open(...asked)
  }
  const ready = dressed.prepare({ ...me, open })
  const begins = vi.fn(async () => 'numbers')
  const numbers = dressed.borrowAside(begins)
  await vi.advanceTimersByTimeAsync(10)
  const copied = dressed.borrowAs(me, now(), async () => null)
  arrive()
  await Promise.all([ready, copied])
  expect(begins).not.toHaveBeenCalled()
  expect(opened).toEqual(['me'])
  await vi.advanceTimersByTimeAsync(8500)
  expect(await numbers).toBe('numbers')
})

it('stops reading a stage half way for a copied item, and reads it afterwards', async () => {
  vi.useFakeTimers()
  const { dressed, person, inEngine, opened } = dressedEngine()
  const stage = person('a stage')
  let copied: Promise<unknown> | null = null
  const read = dressed.readAside(
    {
      ...stage,
      open: async (engine, xml) => {
        await stage.open(engine, xml)
        copied ??= dressed.borrowAs(person('me'), now(), async () => null)
      }
    },
    async (send) => send({ op: 'recalc' })
  )
  await vi.advanceTimersByTimeAsync(100)
  await copied
  expect(opened).toEqual(['a stage', 'me'])
  expect(inEngine).toEqual(['me'])
  await vi.advanceTimersByTimeAsync(8500)
  expect(await read).toMatchObject({ status: 'calculated' })
  expect(inEngine).toEqual(['me', 'a stage'])
})

it('reads what nobody waits for only once nobody copies', async () => {
  vi.useFakeTimers()
  const { dressed, person, inEngine } = dressedEngine()
  await dressed.borrowAs(person('me'), now(), async () => null)
  const read = dressed.readAside(person('a stage'), async (send) => send({ op: 'recalc' }))
  await vi.advanceTimersByTimeAsync(3000)
  expect(inEngine).toEqual(['me'])
  await vi.advanceTimersByTimeAsync(1500)
  expect(await read).toMatchObject({ status: 'calculated' })
  expect(inEngine).toEqual(['me', 'a stage'])
})

it('begins what the person still looks at a second after its answer, unless they copy in a row', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const begins = async (isInARow: boolean): Promise<number> => {
    await dressed.borrowAs(person('me'), now(), async () => null)
    const since = performance.now()
    const at = dressed.borrowAside(async () => performance.now(), {
      since,
      isInARow,
      signal: now()
    })
    await vi.advanceTimersByTimeAsync(20_000)
    return Number(await at) - since
  }
  expect(await begins(false)).toBeLessThanOrEqual(1300)
  expect(await begins(true)).toBeGreaterThanOrEqual(4000)
})

it('waits as for the rest once an item came in between, and no more when nobody wants it', async () => {
  vi.useFakeTimers()
  const { dressed, person } = dressedEngine()
  const stop = new AbortController()
  const began: number[] = []
  let copied: Promise<unknown> | null = null
  const line = dressed.borrowAside(
    async (_engine, _xml, isAwaited) => {
      began.push(performance.now())
      copied ??= dressed.borrowAs(person('me'), now(), async () => null)
      await Promise.resolve()
      return isAwaited() ? GAVE_WAY : 'line'
    },
    { since: performance.now(), isInARow: false, signal: stop.signal }
  )
  const ended = expect(line).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(4500)
  expect(began).toHaveLength(1)
  stop.abort()
  await vi.advanceTimersByTimeAsync(300)
  await ended
  await vi.advanceTimersByTimeAsync(20_000)
  expect(began).toHaveLength(1)
})

it('opens another process while nobody copies, never in front of an item', async () => {
  vi.useFakeTimers()
  const { dressed, person, opened, due } = dressedEngine()
  const copy = (): Promise<unknown> => dressed.borrowAs(person('me'), now(), async () => null)
  due.is = true
  for (let at = 0; at < 10; at += 1) {
    await copy()
    await vi.advanceTimersByTimeAsync(2000)
  }
  expect(opened).toEqual(['me'])
  await vi.advanceTimersByTimeAsync(3000)
  expect(opened).toEqual(['me', '(renewed)'])
  // The person is still in it.
  await copy()
  await vi.advanceTimersByTimeAsync(30_000)
  expect(opened).toEqual(['me', '(renewed)'])
})

it('cleans what keeping one piece after the other leaves, and not in front of an item', async () => {
  const { dressed, person, kept } = dressedEngine()
  await dressed.prepare(person('with a ring'))
  expect(kept.cleans).toBe(0)
  await dressed.prepare(person('with a belt'))
  expect(kept.cleans).toBe(1)
  await dressed.prepare(person('with a hat'))
  expect(kept.cleans).toBe(1)
  let copied: Promise<unknown> | null = null
  const last = person('with a coat')
  await dressed.prepare({
    ...last,
    dress: async (engine) => {
      copied = dressed.borrowAs(last, now(), async (_engine, who) => who)
      return last.dress(engine)
    }
  })
  expect(await copied).toBe('with a coat')
  expect(kept.cleans).toBe(1)
})

it('leaves another process for later also when a screen asks right after an item', async () => {
  vi.useFakeTimers()
  const { dressed, person, opened, due, kept } = dressedEngine()
  due.is = true
  await dressed.readAs(person('me'), async (send) => send({ op: 'recalc' }))
  expect(kept.reads.length).toBeGreaterThan(0)
  expect(kept.reads).not.toContain(false)
  expect(opened).toEqual(['me'])
  await vi.advanceTimersByTimeAsync(30_000)
  expect(opened).toEqual(['me', '(renewed)'])
})

it('stops putting on who the person was once an item waits for who they are now', async () => {
  const { dressed, person, opened } = dressedEngine()
  const put: string[] = []
  let copied: Promise<unknown> | null = null
  const slowly = (key: string): DressedBuild<string> => ({
    ...person(key, 'build'),
    dress: async (_engine, isAwaited) => {
      for (const piece of ['ring', 'belt', 'hat']) {
        if (isAwaited?.()) {
          break
        }
        put.push(`${key}: ${piece}`)
        copied ??= dressed.borrowAs(slowly('now'), now(), async (_one, who) => who)
        await Promise.resolve()
      }
      return key
    }
  })
  await dressed.prepare(slowly('before'))
  expect(await copied).toBe('now')
  expect(put).toEqual(['before: ring', 'now: ring', 'now: belt', 'now: hat'])
  expect(opened).toEqual(['build'])
  // Half of somebody is never taken for them.
  await dressed.borrowAs(slowly('before'), now(), async () => null)
  expect(put.slice(4)).toEqual(['before: ring', 'before: belt', 'before: hat'])
})

it('a search about another build waits for who copies, and that time is not of the search', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] })
  const { dressed, person } = dressedEngine()
  const copy = () =>
    dressed.borrowAs(person('me'), new AbortController().signal, async () => 'measured')
  await copy()
  const { inTurn, clock } = dressed.calm.quietHost({ inTurn: (task) => task() })
  const from = clock()
  let isDone = false
  const turn = inTurn(async () => (isDone = true))
  await vi.advanceTimersByTimeAsync(3_000)
  await copy()
  await vi.advanceTimersByTimeAsync(3_000)
  expect(isDone).toBe(false)
  await vi.advanceTimersByTimeAsync(1_500)
  await turn
  expect(isDone).toBe(true)
  expect(clock() - from).toBeLessThan(600)
})
