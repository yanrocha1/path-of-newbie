import { describe, expect, it } from 'vitest'
import { SwapTrial, type SimulateInWorker } from './pob-engine-trial'

/** A worker that only remembers what was done to its build. */
function worker(): { readonly done: string[]; readonly swap: (name: string) => SimulateInWorker } {
  const done: string[] = []
  return {
    done,
    swap: (name) => async () => {
      done.push(name)
      return {} as Awaited<ReturnType<SimulateInWorker>>
    }
  }
}

describe('SwapTrial', () => {
  it('brings back the open swaps, in order, after a measurement needed the clean build', async () => {
    const { done, swap } = worker()
    const trial = new SwapTrial()
    trial.done(swap('weapon'), 1)
    trial.done(swap('helmet'), 2)
    await trial.resume()
    expect(done).toEqual([])
    trial.workerReloaded()
    expect(trial.isOpen).toBe(true)
    await trial.resume()
    await trial.resume()
    expect(done).toEqual(['weapon', 'helmet'])
  })

  it('does not bring back what the person undid', async () => {
    const { done, swap } = worker()
    const trial = new SwapTrial()
    trial.done(swap('weapon'), 1)
    trial.done(swap('helmet'), 2)
    trial.done(null, 1)
    trial.workerReloaded()
    await trial.resume()
    expect(done).toEqual(['weapon'])
    trial.done(null, 0)
    expect(trial.isOpen).toBe(false)
  })
})
