import { useEffect, useState } from 'react'
import { fileSlot } from '../../../../shared/poe2/build/build-view'
import type { Poe2CalculatedStats, Poe2WishesOfPiece } from '../../../../shared/poe2/engine'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { stageKey, useCalculated } from '../build/calculated'
import { LATE_MS } from '../build/late'
import { useBuild } from '../build/current-build'
import { useShownCharacter } from '../build/shown-character'
import { useLive } from '../live/live-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { useIsOther, usePlayed } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { goesFirst, measureInTurn, useMeasured } from './wishes-in-turn'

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
  // Nor one that does not come.
  const late = setTimeout(forget, LATE_MS)
  answer.then((result) => (result.status === 'calculated' ? undefined : forget()), forget)
  void answer.catch(() => {}).then(() => clearTimeout(late))
  return answer
}

/** The example has no build behind it, and a planner's file does not say the pieces. */
export function useCanAskWishes(): boolean {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const isPlanner = useBuild((state) => state.build?.source.kind === 'planner')
  return isBuild && !isPlanner
}

export type WishesRead = 'calculating' | 'no-level' | 'unknown' | Poe2WishesOfPiece

/** What the app knew of another moment: `again` of another level or point of theirs, `anew` when the app
 *  only knows more or less of them, as when the game is no longer followed. */
export type WishesBefore = 'again' | 'anew'

/** Changes with what the person wears and who they play: main measures their own piece when it knows it. */
function useWho(level: number | null): string {
  const change = useOwnPieces((state) => state.change)
  const character = useLive(({ state }) => state?.character ?? null)
  const isOther = useIsOther()
  // Until it is known which build they play, the answer is of the build's own pieces.
  const played = usePlayed()
  const build = 'build' in played ? played.build.id : played.is
  return JSON.stringify([
    level,
    change,
    isOther,
    build,
    character?.level ?? null,
    character?.taken ?? null
  ])
}

/** The same person in the game, further on. */
function isFurther(before: string, now: string): boolean {
  const [was, is] = [before, now].map((who) => JSON.parse(who) as readonly unknown[])
  const same = [1, 2, 3].every((at) => was![at] === is![at])
  return same && was![4] !== null && is![4] !== null
}

/** Names the numbers of a stage: calculated again, they are others. */
const names = new WeakMap<Poe2CalculatedStats, number>()
let lastName = 0
function nameOf(stats: Poe2CalculatedStats): number {
  const name = names.get(stats) ?? (lastName += 1)
  names.set(stats, name)
  return name
}

/** Where the answer about one place is kept. */
const keptIn = (
  stats: Poe2CalculatedStats,
  place: string,
  change: number,
  isOther: boolean
): string => `${nameOf(stats)}|${place}|${change}|${isOther}`

/** What to look for in each of these places, as far as it is known: the rest is measured in the
 *  background, one piece after the other, and kept. Nothing is measured for an empty list. */
export function useWishesOf(
  slots: readonly ItemSlot[]
): ReadonlyMap<ItemSlot, WishesRead | WishesBefore> {
  const level = useShownCharacter()?.level ?? null
  const selection = useBuild((state) => state.selection)
  const stage = useBuild(({ told, selection: at }) => (told && at ? stageKey(told.key, at) : null))
  const stats = useCalculated((state) => (state.of === stage ? state.stats : null))
  const isWaiting = useCalculated((state) => state.of !== stage || state.working)
  const change = useOwnPieces((state) => state.change)
  const isOther = useIsOther()
  const who = useWho(level)
  const { kept, again } = useMeasured()
  const places = selection ? slots.map((slot) => fileSlot(selection, slot)).join('|') : ''
  useEffect(() => {
    if (!stats || !places || level === null) {
      return
    }
    measureInTurn(
      places.split('|').map((place) => ({
        key: keptIn(stats, place, change, isOther),
        who,
        ask: () => ask(stats, place, level, `${place}|${who}|${again}`),
        isCurrent: () =>
          useCalculated.getState().stats === stats && useOwnPieces.getState().change === change
      }))
    )
  }, [stats, places, level, change, isOther, who, again])
  const readOf = (slot: ItemSlot): WishesRead | WishesBefore => {
    if (level === null || !selection) {
      return 'no-level'
    }
    if (!stats) {
      return isWaiting ? 'calculating' : 'unknown'
    }
    const known = kept.get(keptIn(stats, fileSlot(selection, slot), change, isOther))
    if (!known || known.who === who) {
      return known?.said ?? 'calculating'
    }
    return isFurther(known.who, who) ? 'again' : 'anew'
  }
  return new Map(slots.map((slot) => [slot, readOf(slot)]))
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
  const change = useOwnPieces((state) => state.change)
  const isOther = useIsOther()
  const who = useWho(level)
  const again = useMeasured((state) => state.again)
  // The same question as in What to improve: measured there, or on its way, it is not asked twice.
  const key = `${place}|${who}|${again}`
  const measured = useMeasured(({ kept }) => {
    const known = stats && place ? kept.get(keptIn(stats, place, change, isOther)) : undefined
    return known?.who === who && known.said !== 'unknown' ? known.said : null
  })
  const isMeasured = measured !== null
  const [read, setRead] = useState<{
    of: Poe2CalculatedStats
    key: string
    wishes: Poe2WishesOfPiece | 'unknown'
  } | null>(null)
  useEffect(() => {
    if (!opened || isMeasured || !stats || !place || level === null) {
      return
    }
    let current = true
    const show = (wishes: Poe2WishesOfPiece | 'unknown'): void => {
      if (current) {
        setRead({ of: stats, key, wishes })
      }
    }
    const answer = ask(stats, place, level, key)
    goesFirst(answer)
    answer.then(
      (result) => show(result.status === 'calculated' ? result.values : 'unknown'),
      (error: unknown) => {
        console.error('[poe2] what to look for was not read', error)
        show('unknown')
      }
    )
    return () => {
      current = false
    }
  }, [opened, isMeasured, stats, place, level, key])
  if (level === null) {
    return 'no-level'
  }
  if (!stats) {
    return isWaiting ? 'calculating' : 'unknown'
  }
  if (measured) {
    return measured
  }
  return read?.of === stats && read.key === key ? read.wishes : 'calculating'
}
