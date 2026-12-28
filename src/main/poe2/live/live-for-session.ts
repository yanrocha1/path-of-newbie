import type { Poe2BuildStore } from '../build/build-store'
import type { PobEngineService } from '../engine/pob-engine-service'
import type { HelpedPerson, MeasurePiece } from '../session-help/piece-statuses'
import type { LiveDesk } from './live-desk-type'
import type { OwnForCopied } from './own-copied'
import { ownWishes } from './own-wishes'
import { playedKey, type Played } from './played'

export type LiveForSession = {
  readonly person: () => Promise<HelpedPerson | null>
  /** The character in play, when it is known and what it is played with is not. */
  readonly withoutBuild: () => Promise<string | null>
  /** That build was removed; without one, whether none is left. */
  readonly isBuildGone: (buildKey: string | null) => Promise<boolean>
  readonly measure: MeasurePiece
  readonly isGameOpen: () => boolean | null
  readonly launchedAt: () => number | null
  readonly onChanged: (listener: () => void) => void
  /** The game is no longer followed: what was kept of the person goes. */
  readonly onForget: (listener: () => Promise<boolean>) => void
}

/** The person in play, for the filter and the vendors: with the build they play, even while another one
 *  is on the screens. */
export function liveForSession(of: {
  readonly desk: Pick<LiveDesk, 'state' | 'who'> & Partial<Pick<LiveDesk, 'launchedAt'>>
  readonly service: Pick<PobEngineService, 'readAs'>
  readonly played: () => Promise<Played>
  readonly own: (now: Played) => Promise<OwnForCopied | null>
  readonly build: () => number
  readonly store: Pick<Poe2BuildStore, 'listKept'>
}) {
  const { desk, played, own, build } = of
  const listeners = new Set<() => void>()
  const forgetters = new Set<() => Promise<boolean>>()
  const wishes = ownWishes(of.service, async () => own(await played()))
  const live: LiveForSession = {
    person: async () => {
      // Half way through the log, each line is another level.
      const now = desk.state().isReading ? null : await played()
      const person = now && (await own(now))
      const who = desk.who()
      return now?.kept && now.saved && person
        ? {
            character: who.is === 'character' ? who.key : null,
            buildKey: `${playedKey(now)}/${now.kept.id}/${now.kept.current ? build() : ''}`,
            build: now.saved.build,
            itemSetId: person.itemSetId ?? now.saved.build.sets.activeItemSetId,
            level: person.level,
            act: who.is === 'character' ? (desk.state().campaign?.act ?? null) : null,
            worn: person.pieces
          }
        : null
    },
    withoutBuild: async () => {
      const { who } = await played()
      return !desk.state().isReading && (who.is === 'no-build' || who.is === 'which-build')
        ? who.character.id
        : null
    },
    isBuildGone: async (buildKey) => {
      const all = await of.store.listKept()
      return buildKey === null
        ? all.length === 0
        : !all.some(({ id }) => buildKey.includes(`/${id}/`))
    },
    measure: async (slot, level, signal) => {
      const reading = await wishes({ slot, level: level ?? 1 }, signal)
      return reading?.status === 'calculated' ? reading.values.status : null
    },
    isGameOpen: () => desk.state().playTime?.isOpen ?? null,
    launchedAt: () => desk.launchedAt?.() ?? null,
    onChanged: (listener) => void listeners.add(listener),
    onForget: (listener) => void forgetters.add(listener)
  }
  return {
    live,
    changed: (): void => listeners.forEach((listener) => listener()),
    forget: async (): Promise<boolean> =>
      (await Promise.all([...forgetters].map((forget) => forget()))).every(Boolean)
  }
}
