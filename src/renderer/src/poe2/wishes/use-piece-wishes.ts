import { useEffect, useState } from 'react'
import { fileSlot } from '../../../../shared/poe2/build/build-view'
import type { Poe2CalculatedStats, Poe2WishesOfPiece } from '../../../../shared/poe2/engine'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { useShownCharacter } from '../build/shown-character'
import { useLive } from '../live/live-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { useIsOther } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'

type Answer = ReturnType<Window['api']['poe2Engine']['pieceWishes']>

/** Kept with the numbers of the stage, so another build or another stage asks again. */
const asked = new WeakMap<Poe2CalculatedStats, Map<string, Answer>>()

function ask(stats: Poe2CalculatedStats, slot: string, level: number, key: string): Answer {
  const known = asked.get(stats) ?? new Map<string, Answer>()
  asked.set(stats, known)
  const kept = known.get(key)
  if (kept) {
    return kept
  }
  const answer = window.api.poe2Engine.pieceWishes({ slot, level })
  known.set(key, answer)
  // Only an answer with numbers is kept: opening the piece again asks again.
  const forget = (): void => void (known.get(key) === answer && known.delete(key))
  answer.then((result) => (result.status === 'calculated' ? undefined : forget()), forget)
  return answer
}

/** The example has no build behind it, and a planner's file does not say the pieces. */
export function useCanAskWishes(): boolean {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const isPlanner = useBuild((state) => state.build?.source.kind === 'planner')
  return isBuild && !isPlanner
}

export type WishesRead = 'calculating' | 'no-level' | 'unknown' | Poe2WishesOfPiece

/** Changes with what the person wears and who they play: main measures their own piece when it knows it. */
function useWho(): string {
  const change = useOwnPieces((state) => state.change)
  const character = useLive(({ state }) => state?.character ?? null)
  const isOther = useIsOther()
  return JSON.stringify([change, isOther, character?.level ?? null, character?.taken ?? null])
}

/** What to look for in the piece of one place. Nothing is calculated until it is opened. */
export function usePieceWishes(slot: ItemSlot, opened: boolean): WishesRead {
  const level = useShownCharacter()?.level ?? null
  const selection = useBuild((state) => state.selection)
  const stage = useBuild(({ told, selection: at }) => (told && at ? stageKey(told.key, at) : null))
  // The engine is on this stage only once its numbers are here.
  const stats = useCalculated((state) => (state.of === stage ? state.stats : null))
  const isWaiting = useCalculated((state) => state.of !== stage || state.working)
  const place = selection && fileSlot(selection, slot)
  const key = `${place}|${level}|${useWho()}`
  const [read, setRead] = useState<{
    of: Poe2CalculatedStats
    key: string
    wishes: Poe2WishesOfPiece | 'unknown'
  } | null>(null)
  useEffect(() => {
    if (!opened || !stats || !place || level === null) {
      return
    }
    let current = true
    const show = (wishes: Poe2WishesOfPiece | 'unknown'): void => {
      if (current) {
        setRead({ of: stats, key, wishes })
      }
    }
    ask(stats, place, level, key).then(
      (result) => show(result.status === 'calculated' ? result.values : 'unknown'),
      (error: unknown) => {
        console.error('[poe2] what to look for was not read', error)
        show('unknown')
      }
    )
    return () => {
      current = false
    }
  }, [opened, stats, place, level, key])
  if (level === null) {
    return 'no-level'
  }
  if (!stats) {
    return isWaiting ? 'calculating' : 'unknown'
  }
  return read?.of === stats && read.key === key ? read.wishes : 'calculating'
}
