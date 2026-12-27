import { useMemo } from 'react'
import { atlasOwner, type AtlasOwner } from '../atlas/atlas-owner'
import type { AiId } from '../ai/ai-registry'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import {
  updatePreferences,
  usePoe2Preferences,
  type Poe2Preferences
} from '../preferences/preferences-store'
import { chatPlace, GENERAL, tiedTo, withMain, type ChatPlace } from './chat-builds'

const NO_TWINS: readonly string[] = []

type Shown = Pick<Poe2Preferences, 'character' | 'chatBuilds'>
type Loaded = Pick<ReturnType<typeof useBuild.getState>, 'build' | 'loaded'>

function placeOf(
  { character, chatBuilds }: Shown,
  { build, loaded }: Loaded,
  others: readonly string[]
): ChatPlace {
  if (character !== 'build') {
    return { id: GENERAL, twins: NO_TWINS }
  }
  return build || loaded
    ? chatPlace(chatBuilds, build && atlasOwner(build), others)
    : { id: chatBuilds.current, twins: NO_TWINS }
}

/** The build the conversation is about now; null without one. */
export function chatOwner(): AtlasOwner | null {
  const { build } = useBuild.getState()
  return usePoe2Preferences.getState().character === 'build' && build ? atlasOwner(build) : null
}

export const currentPlace = (): ChatPlace =>
  placeOf(usePoe2Preferences.getState(), useBuild.getState(), useKeptBuilds.getState().others)

export function useChatPlace(): ChatPlace {
  const character = usePoe2Preferences((state) => state.character)
  const chatBuilds = usePoe2Preferences((state) => state.chatBuilds)
  const build = useBuild((state) => state.build)
  const loaded = useBuild((state) => state.loaded)
  const others = useKeptBuilds((state) => state.others)
  return useMemo(
    () => placeOf({ character, chatBuilds }, { build, loaded }, others),
    [character, chatBuilds, build, loaded, others]
  )
}

/** The conversation the person picked is this build's from now on. */
export function makeMain(ai: AiId, sessionId: string): void {
  const { chatBuilds } = usePoe2Preferences.getState()
  const mine = { id: currentPlace().id, ai, sessionId }
  updatePreferences({ chatBuilds: withMain(chatBuilds, chatOwner(), mine) })
}

/** The build goes back to the conversation it had, whichever one is on the screen by now. */
export function restoreMain(
  owner: AtlasOwner | null,
  mine: { readonly id: string; readonly ai: AiId; readonly sessionId: string }
): void {
  const { chatBuilds } = usePoe2Preferences.getState()
  const { current } = chatBuilds
  updatePreferences({ chatBuilds: { ...withMain(chatBuilds, owner, mine), current } })
}

/** Until the saved build is read nobody knows whose the conversation on the screen is: tied then, it
 *  would be taken from that build. */
export const isPlaceKnown = (): boolean => {
  const { build, loaded } = useBuild.getState()
  return usePoe2Preferences.getState().character !== 'build' || build !== null || loaded
}

export const usePlaceKnown = (): boolean => {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  return useBuild(({ build, loaded }) => !isBuild || build !== null || loaded)
}

/** Resolves when it is known, at once when it already is. */
export function placeKnown(): Promise<void> {
  return new Promise((resolve) => {
    if (isPlaceKnown()) {
      resolve()
      return
    }
    const stop = useBuild.subscribe(() => {
      if (isPlaceKnown()) {
        stop()
        resolve()
      }
    })
  })
}

/** Keeps the build on the screen tied to the conversation it shows, so its next version finds it. */
export function settleChat(ai: AiId, sessionId: string): void {
  if (!isPlaceKnown()) {
    return
  }
  const { chatBuilds } = usePoe2Preferences.getState()
  const owner = chatOwner()
  const { id } = currentPlace()
  const mine = chatBuilds.builds[id]
  if (mine?.main[ai] !== sessionId) {
    // One from before the builds had theirs.
    makeMain(ai, sessionId)
  } else if (
    chatBuilds.current !== id ||
    (owner !== null &&
      ((mine.level ?? 0) < owner.level || owner.exact.some((name) => chatBuilds.of[name] !== id)))
  ) {
    updatePreferences({ chatBuilds: tiedTo(chatBuilds, owner, id) })
  }
}

/** For the same character, saved again in its own file: whatever it became since, also another
 *  ascendancy, its conversation goes on. Call it before the new build, and what it gives after. */
export function holdChat(): () => void {
  const { id } = currentPlace()
  const isKept = Object.hasOwn(usePoe2Preferences.getState().chatBuilds.builds, id)
  return () => {
    if (isKept && currentPlace().id !== id) {
      chooseBuildChat(id)
    }
  }
}

/** The person said that the build on the screen is this one, whose conversation is kept. */
export function chooseBuildChat(id: string): void {
  const { chatBuilds } = usePoe2Preferences.getState()
  updatePreferences({ chatBuilds: tiedTo(chatBuilds, chatOwner(), id) })
}
