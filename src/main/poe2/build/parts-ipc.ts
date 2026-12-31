import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { ipcMain } from 'electron'
import {
  POE2_BUILD_CHANNELS,
  type DroppedFile,
  type JoinResult,
  type KeptFiles,
  type LeftOut
} from '../../../shared/poe2/build'
import type { BuildFollower } from './build-follower'
import { assertAppRenderer, failureResult, LONGEST_ID, withoutPlaces } from './build-ipc-guards'
import { MAX_BUILD_ZIP_BYTES } from './build-zip'
import type { FoundBuilds } from './found-builds'
import { joinRequestIn, type PartsDesk } from './parts-desk'

/** More than any guide has, with room for a mistake. */
const MOST_DROPPED = 20

const isDropped = (value: unknown): value is DroppedFile => {
  const { name, bytes, made }: Partial<Record<keyof DroppedFile, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    typeof name === 'string' &&
    name.length <= 260 &&
    bytes instanceof Uint8Array &&
    bytes.byteLength <= MAX_BUILD_ZIP_BYTES &&
    (made === undefined || Number.isFinite(made))
  )
}

/** Those the person picked themself. One that is too large, or does not open, comes empty: it counts
 *  as no build. */
export const openedFiles = (places: readonly string[]) =>
  Promise.all(
    places.slice(0, MOST_DROPPED).map(async (place) => {
      const file = await stat(place).catch(() => null)
      const isFine = file !== null && file.isFile() && file.size <= MAX_BUILD_ZIP_BYTES
      const bytes = isFine ? await readFile(place).catch(() => Buffer.alloc(0)) : Buffer.alloc(0)
      return { fileName: path.basename(place), bytes, ...(file && { made: file.mtimeMs }) }
    })
  )

/** The phases of a guide, by the ids of the lists: no place on the disk comes in or goes out. */
export function registerPartsHandlers({
  desk,
  found,
  follower
}: {
  readonly desk: PartsDesk
  readonly found: FoundBuilds
  readonly follower: BuildFollower
}): void {
  ipcMain.handle(POE2_BUILD_CHANNELS.keepFiles, async (event, raw: unknown): Promise<KeptFiles> => {
    assertAppRenderer(event.sender)
    if (!Array.isArray(raw) || raw.length > MOST_DROPPED || !raw.every(isDropped)) {
      throw new Error('Blocked by Path of Newbie: invalid files')
    }
    const files = raw.map(({ name, bytes, made }) => ({
      fileName: name.split(/[\\/]/).at(-1) ?? '',
      bytes,
      ...(made !== undefined && { made })
    }))
    return withoutPlaces(() => desk.keep(files))
  })

  ipcMain.handle(POE2_BUILD_CHANNELS.keepFound, async (event, raw: unknown): Promise<KeptFiles> => {
    assertAppRenderer(event.sender)
    if (!Array.isArray(raw) || raw.length > MOST_DROPPED) {
      throw new Error('Blocked by Path of Newbie: invalid files')
    }
    const ids: string[] = []
    const out: LeftOut[] = []
    for (const id of raw) {
      const file = await found.read(id).catch(() => null)
      const kept = file && {
        ...(await desk.keep([
          {
            fileName: file.fileName,
            bytes: Buffer.from(file.text),
            ...(file.made !== undefined && { made: file.made })
          }
        ]))
      }
      ids.push(...(kept?.ids ?? []))
      out.push(...(kept?.out ?? [{ name: '', why: 'broken' } as const]))
    }
    return { ids, out }
  })

  ipcMain.handle(POE2_BUILD_CHANNELS.partsOf, (event, id: unknown) => {
    assertAppRenderer(event.sender)
    if (typeof id !== 'string' || id.length > LONGEST_ID) {
      throw new Error('Blocked by Path of Newbie: invalid kept build')
    }
    return withoutPlaces(() => desk.partsOf(id))
  })

  ipcMain.handle(
    POE2_BUILD_CHANNELS.joinParts,
    async (event, raw: unknown): Promise<JoinResult> => {
      assertAppRenderer(event.sender)
      const request = joinRequestIn(raw)
      if (!request) {
        return { ok: false, error: { code: 'bad-file' } }
      }
      try {
        const joined = await desk.join(request)
        if ('swaps' in joined) {
          return { ok: false, swaps: joined.swaps }
        }
        await follower.cannotFollow(joined.build, 'planner')
        return { ok: true, build: joined.build }
      } catch (error) {
        return failureResult(error)
      }
    }
  )
}
