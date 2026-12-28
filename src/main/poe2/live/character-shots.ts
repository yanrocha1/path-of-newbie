import { ipcMain } from 'electron'
import { phaseAtLevel, phasesOf } from '../../../shared/poe2/build/phases'
import {
  onBody,
  POE2_LIVE_CHANNELS,
  type CharacterShots,
  type OwnNumbers,
  type WornPiece
} from '../../../shared/poe2/live'
import {
  shotNumbers,
  sinceNewPieces,
  type PiecesChange
} from '../../../shared/poe2/live/character-shots'
import type { LiveDesk } from './live-desk-type'
import { onlyApp, quietly } from './live-ipc-guards'
import type { Played } from './played'
import { shotBook, type ShotOf } from './shot-book'

/** Several changes in a row, as the points of a new level, are measured once. */
const WAIT_MS = 5_000

/** Keeps how the character in play is each time their level, a piece or the stage changes. */
export function characterShots(of: {
  readonly folder: string
  readonly desk: Pick<LiveDesk, 'who' | 'own' | 'state'>
  readonly played: () => Promise<Played>
  readonly pieces: () => Promise<readonly WornPiece[]>
  readonly numbers: () => Promise<OwnNumbers>
  /** Erased with the shots, for the same reasons. */
  readonly last: { readonly forget: () => Promise<void> }
  readonly wait?: number
}) {
  const { folder, desk, played, pieces, numbers, last, wait = WAIT_MS } = of
  const book = shotBook(folder)
  let timer: NodeJS.Timeout | undefined

  async function now(): Promise<{ character: string; of: ShotOf } | null> {
    const { kept, saved } = await played()
    // Last, so that all of it is of the same character.
    const worn = await pieces()
    const who = desk.who()
    const own = desk.own()
    if (who.is !== 'character' || !own || !kept || !saved || onBody(worn).length === 0) {
      return null
    }
    const stage = phaseAtLevel(phasesOf(saved.build), own.level)?.key ?? ''
    return {
      character: who.key,
      of: { level: own.level, build: kept.id, stage, pieces: worn, points: own.taken }
    }
  }

  async function take(): Promise<void> {
    const mine = await now()
    if (!mine || (await book.has(mine.character, mine.of))) {
      return
    }
    const measured = await numbers()
    const isStill = JSON.stringify(await now()) === JSON.stringify(mine)
    if (!isStill || (measured.status !== 'calculated' && measured.reason === 'replaced')) {
      look()
      return
    }
    if (measured.status === 'calculated' && desk.state().on) {
      await book.add(mine.character, mine.of, {
        ...shotNumbers(measured.stats),
        pieces: measured.ownPieces,
        ...(desk.state().character?.source === 'build-file' && { pointsOfBuild: true })
      })
    }
  }

  function look(): void {
    clearTimeout(timer)
    timer = setTimeout(() => {
      take().catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] how the character is was not kept', error.code ?? error)
      )
    }, wait)
    timer.unref()
  }

  ipcMain.handle(POE2_LIVE_CHANNELS.shots, async (event): Promise<readonly CharacterShots[]> => {
    onlyApp(event)
    const known = desk.state().characters.map(({ id }) => id)
    return quietly(
      Promise.all(known.map(async (character) => ({ character, shots: await book.of(character) })))
    )
  })
  /** With the game no longer followed nothing says whose they are. */
  async function forget(): Promise<void> {
    clearTimeout(timer)
    await Promise.all([book.forget(), last.forget()])
  }
  return {
    look,
    forget,
    /** With the pieces of this moment, without the wait of `look`. */
    async change(): Promise<PiecesChange | null> {
      const mine = await now()
      if (!mine) {
        return null
      }
      clearTimeout(timer)
      await take()
      // Not measured now: the last one is of other pieces.
      return (await book.has(mine.character, mine.of))
        ? sinceNewPieces(await book.of(mine.character))
        : null
    },
    /** One left behind by an erasing that was cut short. */
    forgetWhenOff(ready: Promise<void>): void {
      ready
        .then(() => (desk.state().on ? undefined : forget()))
        .catch((error: NodeJS.ErrnoException) =>
          console.error('[poe2] how the characters were was not erased', error.code)
        )
    }
  }
}

/** The person had what the app knows of them erased; false when something stayed. */
export const forgetPerson =
  (
    desk: Pick<LiveDesk, 'forgetSession'>,
    shots: Pick<ReturnType<typeof characterShots>, 'forget'>
  ) =>
  async (): Promise<boolean> => {
    const [session, erased] = await Promise.allSettled([desk.forgetSession(), shots.forget()])
    return session.status === 'fulfilled' && session.value && erased.status === 'fulfilled'
  }
