import { ipcMain } from 'electron'
import { POE2_BUILD_CHANNELS, type Poe2BuildImportResult } from '../../../shared/poe2/build'
import { heraldPaceIn } from '../../../shared/poe2/engine'
import { keptRoomsIn } from '../../../shared/poe2/live/said-rooms'
import { assertAppRenderer, failureResult, LONGEST_ID, withoutPlaces } from './build-ipc-guards'
import type { Poe2BuildStore } from './build-store'
import { isCharacterId, labelIn, markedIn, stageIn } from './kept-list'

/** The person's list of builds: by the ids the list itself gave. */
export function registerKeptHandlers(store: Poe2BuildStore): void {
  const keptId = (raw: unknown): string => {
    if (typeof raw !== 'string' || raw.length > LONGEST_ID) {
      throw new Error('Blocked by Path of Newbie: invalid kept build')
    }
    return raw
  }
  ipcMain.handle(POE2_BUILD_CHANNELS.listKept, (event) => {
    assertAppRenderer(event.sender)
    return withoutPlaces(() => store.listKept())
  })
  ipcMain.handle(
    POE2_BUILD_CHANNELS.useKept,
    async (event, raw: unknown): Promise<Poe2BuildImportResult> => {
      assertAppRenderer(event.sender)
      const id = keptId(raw)
      try {
        return { ok: true, build: await store.use(id) }
      } catch (error) {
        return failureResult(error)
      }
    }
  )
  ipcMain.handle(POE2_BUILD_CHANNELS.removeKept, async (event, raw: unknown): Promise<void> => {
    assertAppRenderer(event.sender)
    const id = keptId(raw)
    await withoutPlaces(() => store.remove(id))
  })
  ipcMain.handle(
    POE2_BUILD_CHANNELS.keepStage,
    async (event, importedAt: unknown, raw: unknown): Promise<void> => {
      assertAppRenderer(event.sender)
      const stage = stageIn(raw)
      if (stage === null && raw !== null) {
        throw new Error('Blocked by Path of Newbie: invalid stage')
      }
      await withoutPlaces(() => store.edits.keepStage(keptId(importedAt), stage))
    }
  )

  ipcMain.handle(
    POE2_BUILD_CHANNELS.renameKept,
    async (event, raw: unknown, label: unknown): Promise<void> => {
      assertAppRenderer(event.sender)
      const id = keptId(raw)
      if (typeof label !== 'string') {
        throw new Error('Blocked by Path of Newbie: invalid name of a build')
      }
      await withoutPlaces(() => store.edits.rename(id, labelIn(label)))
    }
  )
  ipcMain.handle(
    POE2_BUILD_CHANNELS.linkCharacter,
    async (event, character: unknown, raw: unknown): Promise<void> => {
      assertAppRenderer(event.sender)
      if (!isCharacterId(character)) {
        throw new Error('Blocked by Path of Newbie: invalid character')
      }
      const id = raw === null ? null : keptId(raw)
      await withoutPlaces(() => store.edits.linkCharacter(character, id))
    }
  )
  ipcMain.handle(
    POE2_BUILD_CHANNELS.keepMarked,
    async (event, importedAt: unknown, raw: unknown): Promise<void> => {
      assertAppRenderer(event.sender)
      const at = keptId(importedAt)
      const marked = markedIn(raw)
      if (marked === undefined) {
        throw new Error('Blocked by Path of Newbie: invalid points')
      }
      await withoutPlaces(() => store.edits.keepMarked(at, marked))
    }
  )
  ipcMain.handle(
    POE2_BUILD_CHANNELS.keepRooms,
    async (event, importedAt: unknown, raw: unknown): Promise<void> => {
      assertAppRenderer(event.sender)
      const at = keptId(importedAt)
      const rooms = keptRoomsIn(raw)
      if (raw !== null && !rooms) {
        throw new Error('Blocked by Path of Newbie: invalid points of a set')
      }
      await withoutPlaces(() => store.edits.keepRooms(at, rooms))
    }
  )
  ipcMain.handle(
    POE2_BUILD_CHANNELS.keepPace,
    async (event, importedAt: unknown, raw: unknown): Promise<void> => {
      assertAppRenderer(event.sender)
      const at = keptId(importedAt)
      const pace = heraldPaceIn(raw)
      if (raw !== null && !pace) {
        throw new Error('Blocked by Path of Newbie: invalid pace')
      }
      await withoutPlaces(() => store.edits.keepPace(at, pace))
    }
  )
}
