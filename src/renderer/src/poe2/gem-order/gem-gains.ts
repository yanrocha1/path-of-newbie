import { useEffect, useLayoutEffect } from 'react'
import { create } from 'zustand'
import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'

type Gains = ReadonlyMap<string, number>
type OfStage = { readonly of: string; readonly gains: Gains }

/** `shown`: the ones the order on the screen goes by. The list never changes places in front of the
 *  person: what comes meanwhile waits for the next time the gems are opened. */
export const useGemGains = create<{ came: OfStage | null; shown: OfStage | null }>(() => ({
  came: null,
  shown: null
}))

/** By its numbers, so another build or another stage asks again; `done` ones are not asked twice. */
const asked = new WeakMap<Poe2CalculatedStats, { done: boolean }>()

async function ask(of: string, stats: Poe2CalculatedStats): Promise<void> {
  // Off in the list of what the window may ask, the order stays as it is.
  if (asked.has(stats) || !('gemGains' in window.api.poe2Engine)) {
    return
  }
  const turn = { done: false }
  asked.set(stats, turn)
  const forget = (): void => void (asked.get(stats) === turn && asked.delete(stats))
  try {
    const result = await window.api.poe2Engine.gemGains()
    // Of another stage when the person moved on meanwhile.
    if (result.status === 'calculated' && useCalculated.getState().stats === stats) {
      const gains = new Map(result.values.map(({ skill, gain }) => [skill, gain]))
      useGemGains.setState({ came: { of, gains } })
      turn.done = true
    } else {
      forget()
    }
  } catch (error) {
    forget()
    console.error('[poe2] what a level more gives was not read', error)
  }
}

function stop(stats: Poe2CalculatedStats): void {
  if (asked.get(stats)?.done !== false) {
    return
  }
  asked.delete(stats)
  window.api.poe2Engine.stopGemGains().catch((error: unknown) => {
    console.error('[poe2] what a level more gives was not stopped', error)
  })
}

/** What a level more of each gem gives in this stage, once the person already saw it without that. */
export const gainsShown = (shown: OfStage | null, stage: string | null): Gains | undefined =>
  shown?.of === stage ? shown?.gains : undefined

/** For the screen with the gems: asks the engine, and takes what came before it opened. */
export function useAskedGains(): void {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const stage = useBuild(({ told, selection }) =>
    told && selection ? stageKey(told.key, selection) : null
  )
  const stats = useCalculated((state) => (state.of === stage ? state.stats : null))
  useLayoutEffect(() => {
    const { came, shown } = useGemGains.getState()
    if (came && came.of === stage && came !== shown) {
      useGemGains.setState({ shown: came })
    }
  }, [stage])
  useEffect(() => {
    if (isBuild && stage && stats) {
      void ask(stage, stats)
      return () => stop(stats)
    }
    return undefined
  }, [isBuild, stage, stats])
}
