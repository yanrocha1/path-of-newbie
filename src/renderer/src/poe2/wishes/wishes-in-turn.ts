import { create } from 'zustand'
import { calculate, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import type { Poe2PhaseReading, Poe2WishesOfPiece } from '../../../../shared/poe2/engine'

export type Measured = Poe2WishesOfPiece | 'unknown'
export type ToMeasure = {
  /** Where its answer is kept: the numbers of the stage, the place and the pieces worn. */
  readonly key: string
  /** Of whom: another level or point asks again, and until then the last answer stays. */
  readonly who: string
  readonly ask: () => Promise<Poe2PhaseReading<Poe2WishesOfPiece>>
  /** Whether main would still answer about this stage and these pieces. */
  readonly isCurrent: () => boolean
}
type Kept = { readonly who: string; readonly said: Measured }

const MOST_KEPT = 200
const MOST_AGAIN = 3
/** Main let go of the question for another one, or the engine was changing its stage. */
const NOT_ANSWERED: ReadonlySet<string> = new Set(['cancelled', 'build-changed'])

/** What the engine already said of each piece. Stays while the app is open, whatever tab is shown. */
export const useMeasured = create<{ kept: ReadonlyMap<string, Kept>; again: number }>(() => ({
  kept: new Map(),
  again: 0
}))

function keep(key: string, one: Kept): void {
  useMeasured.setState(({ kept }) => {
    const rest = [...kept].filter(([other]) => other !== key).slice(1 - MOST_KEPT)
    return { kept: new Map([...rest, [key, one]]) }
  })
}

const isKept = ({ key, who }: ToMeasure): boolean =>
  useMeasured.getState().kept.get(key)?.who === who

/** What the person opened goes before this queue, which waits for it. */
const first = new Set<Promise<unknown>>()
export function goesFirst(answer: Promise<unknown>): void {
  first.add(answer)
  const over = (): void => void first.delete(answer)
  answer.then(over, over)
}

let queue: readonly ToMeasure[] = []
let isRunning = false

async function measure(one: ToMeasure): Promise<void> {
  for (let again = 0; ; again += 1) {
    while (first.size > 0) {
      await Promise.allSettled(first)
    }
    if (!one.isCurrent()) {
      return
    }
    const reading = await one.ask().catch((error: unknown) => {
      console.error('[poe2] what to look for was not read', error)
      return null
    })
    if (!one.isCurrent()) {
      return
    }
    if (reading?.status === 'calculated') {
      keep(one.key, { who: one.who, said: reading.values })
      return
    }
    // A question of the person is the usual reason, and does not count.
    if (reading && NOT_ANSWERED.has(reading.reason) && (first.size > 0 || again < MOST_AGAIN)) {
      again -= first.size > 0 ? 1 : 0
      continue
    }
    keep(one.key, { who: one.who, said: 'unknown' })
    return
  }
}

/** One piece at a time, on its own: closing the tab stops nothing, and a new list takes the place of
 *  what was still waiting. */
export function measureInTurn(wanted: readonly ToMeasure[]): void {
  queue = wanted.filter((one) => !isKept(one))
  if (isRunning) {
    return
  }
  isRunning = true
  const run = async (): Promise<void> => {
    for (let next = queue[0]; next; next = queue[0]) {
      queue = queue.slice(1)
      if (!isKept(next)) {
        await measure(next)
      }
    }
    isRunning = false
  }
  void run()
}

/** The person asked for the pieces the engine did not answer about. */
export function measureAgain(): void {
  useMeasured.setState(({ kept, again }) => ({
    kept: new Map([...kept].filter(([, { said }]) => said !== 'unknown')),
    again: again + 1
  }))
  // Nothing can be measured before the numbers of the stage, and those may be what failed.
  const { build, told, selection } = useBuild.getState()
  if (build && told && selection && useCalculated.getState().isFailed) {
    void calculate(told.key, build, selection)
  }
}
