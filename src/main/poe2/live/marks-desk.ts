import type { PointClick, RoomSaid } from '../../../shared/poe2/live'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { LiveMemory } from './live-memory'
import { stampOf } from './log-overlap'
import type { PassivePoints } from './passive-points'
import { afterClick, afterNumber, beforeClick } from './person-marks'
import { afterRoom } from './rooms-of-sets'
import { withSets } from './set-costs'
import type { Rebuilt } from './rebuilt'

type Now = {
  readonly memory: LiveMemory
  readonly points: PassivePoints
  /** What the log alone tells. */
  readonly read: Rebuilt
  readonly build: Poe2Build | null
}

/** The points the person clicks and the number they type, and the way back from the last click. */
export function marksDesk(desk: {
  inTurn: (work: () => Promise<void>) => Promise<void>
  now: () => Now | null
  keep: (next: LiveMemory, now: Now) => Promise<void>
}): {
  correct: (count: number | null) => Promise<void>
  mark: (click: PointClick) => Promise<void>
  undoMark: (of: string) => Promise<void>
  sayRoom: (said: RoomSaid) => Promise<void>
  forget: () => void
} {
  let last: { readonly of: string; readonly before: LiveMemory } | null = null
  const change = (next: (now: Now) => LiveMemory | null): Promise<void> =>
    desk.inTurn(async () => {
      const plain = desk.now()
      const shown = plain?.read.characters.find(({ key }) => key === plain.read.current)
      const now = plain && {
        ...plain,
        points: withSets(plain.points, plain.build, shown?.level ?? null, shown?.enteredAt)
      }
      const memory = now && next(now)
      if (now && memory) {
        await desk.keep(memory, now)
      }
    })
  return {
    correct: (count) =>
      change((now) => {
        if (now.memory.said?.character === null) {
          // They play one the game told nothing of: the number is not of the one it did.
          return null
        }
        last = null
        return afterNumber(now.memory, count, { ...now, at: stampOf(new Date()) })
      }),
    mark: (click) =>
      change((now) => {
        const next = afterClick(now.memory, click, { ...now, at: stampOf(new Date()) })
        last = next ? { of: click.of, before: now.memory } : last
        return next
      }),
    undoMark: (of) =>
      change(({ memory, read }) => {
        if (last?.of !== of || read.current !== of) {
          return null
        }
        const { before } = last
        last = null
        return beforeClick(memory, before, of)
      }),
    sayRoom: (said) =>
      change((now) => afterRoom(now.memory, said, { ...now, at: stampOf(new Date()) })),
    forget: () => {
      last = null
    }
  }
}
