import { create } from 'zustand'
import { calculate, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { LATE_MS } from '../build/late'
import type { Poe2PhaseReading, Poe2WishesOfPiece } from '../../../../shared/poe2/engine'

export type Measured = Poe2WishesOfPiece | 'unknown'
export type ToMeasure = {
  /** Where its answer is kept: the numbers of the stage, the place and the pieces worn. */
  readonly key: string
  /** Of whom: another level or point asks again, and the last answer is then of before. */
  readonly who: string
  readonly ask: () => Promise<Poe2PhaseReading<Poe2WishesOfPiece>>
  /** Whether main would still answer about this stage and these pieces. */
  readonly isCurrent: () => boolean
}
type Kept = { readonly who: string; readonly said: Measured }

const MOST_KEPT = 200
const MOST_AGAIN = 3
/** Main let go of the question for another one, or the engine was changing its stage. */
type Reading = Awaited<ReturnType<ToMeasure['ask']>> | null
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

/** What the person opened goes before this queue, which waits for it, but not for ever. */
const first = new Set<Promise<unknown>>()
export function goesFirst(answer: Promise<unknown>): void {
  first.add(answer)
  const over = (): void => {
    clearTimeout(late)
    first.delete(answer)
    firstOver()
  }
  const late = setTimeout(over, LATE_MS)
  answer.then(over, over)
}
let firstOver = (): void => {}
const noneFirst = (): Promise<void> =>
  new Promise((resolve) => {
    firstOver = () => (first.size === 0 ? resolve() : undefined)
  })

let queue: readonly ToMeasure[] = []
/** The one being asked, and how to go on without its answer. */
let now: { readonly one: ToMeasure; readonly letGo: () => void } | null = null

/** One that came after the queue stopped waiting for it still counts, if nothing newer did. */
function keepLate({ key, who, isCurrent }: ToMeasure, reading: Reading): void {
  const kept = useMeasured.getState().kept.get(key)
  if (
    reading?.status === 'calculated' &&
    isCurrent() &&
    kept?.who === who &&
    kept.said === 'unknown'
  ) {
    keep(key, { who, said: reading.values })
  }
}

async function measure(one: ToMeasure, gone: Promise<'gone'>): Promise<void> {
  for (let again = 0; ; again += 1) {
    const isGone = first.size > 0 && (await Promise.race([noneFirst(), gone])) === 'gone'
    if (isGone || !one.isCurrent()) {
      return
    }
    const answer = one.ask().catch((error: unknown) => {
      console.error('[poe2] what to look for was not read', error)
      return null
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), LATE_MS)
    })
    const reading = await Promise.race([answer, late, gone])
    clearTimeout(timer)
    if (reading === 'gone' || !one.isCurrent()) {
      return
    }
    if (reading === 'late') {
      keep(one.key, { who: one.who, said: 'unknown' })
      void answer.then((came) => keepLate(one, came))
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
 *  what was still waiting, also of the one being asked when it is no longer wanted. */
export function measureInTurn(wanted: readonly ToMeasure[]): void {
  queue = wanted.filter((one) => !isKept(one))
  if (now) {
    const { one, letGo } = now
    if (!queue.some(({ key, who }) => key === one.key && who === one.who)) {
      letGo()
    }
    return
  }
  const run = async (): Promise<void> => {
    for (let next = queue[0]; next; next = queue[0]) {
      const one = next
      queue = queue.slice(1)
      if (!isKept(one)) {
        const gone = new Promise<'gone'>((resolve) => {
          now = { one, letGo: () => resolve('gone') }
        })
        await measure(one, gone)
      }
    }
    now = null
  }
  void run()
}

/** The person asked for the pieces the engine did not answer about, or answered with the build's. */
export function measureAgain(): void {
  useMeasured.setState(({ kept, again }) => ({
    kept: new Map([...kept].filter(([, { said }]) => said !== 'unknown' && said.own !== null)),
    again: again + 1
  }))
  // Nothing can be measured before the numbers of the stage, and those may be what failed.
  const { build, told, selection } = useBuild.getState()
  if (build && told && selection && useCalculated.getState().isFailed) {
    void calculate(told.key, build, selection)
  }
}
