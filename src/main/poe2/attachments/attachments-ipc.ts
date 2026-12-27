import { ipcMain, net } from 'electron'
import {
  ATTACHMENT_CHANNELS,
  MAX_ATTACHMENT_BYTES,
  MOST_ATTACHMENTS,
  type KeepAttachmentResult
} from '../../../shared/poe2/attachments'
import { assertAppRenderer } from '../build/build-ipc-guards'
import { BuildReader } from '../build/build-reader'
import { plannerGameDataReader } from '../build/planner-game-data'
import type { PobEngineService } from '../engine/pob-engine-service'
import { AttachmentDesk } from './attachment-desk'
import { setAttachments } from './attachments-door'
import type { AttachmentStore } from './held-files'

const LONGEST_NAME = 1000
const LONGEST_PATH = 8192

const isPath = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= LONGEST_PATH

/** Keeps what the person attaches and gives the AI of that conversation the way to read it. */
export function registerPoe2Attachments(
  store: () => Promise<AttachmentStore | null>,
  service: Pick<PobEngineService, 'pobRoot'>
): void {
  const reader = new BuildReader({
    now: () => new Date().toISOString(),
    fetchDeps: { isOnline: () => net.isOnline() },
    plannerData: plannerGameDataReader(service.pobRoot)
  })
  const desk = new AttachmentDesk({ store, reader })
  setAttachments(desk)
  ipcMain.handle(
    ATTACHMENT_CHANNELS.keep,
    async (event, file: unknown): Promise<KeepAttachmentResult> => {
      assertAppRenderer(event.sender)
      const { name, bytes }: { name?: unknown; bytes?: unknown } = Object(file)
      if (typeof name !== 'string' || !name || name.length > LONGEST_NAME) {
        return { ok: false, why: 'failed' }
      }
      if (!(bytes instanceof Uint8Array)) {
        return { ok: false, why: 'failed' }
      }
      if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
        return { ok: false, why: 'size' }
      }
      try {
        return await desk.keep(name, bytes)
      } catch (error) {
        console.error('[poe2] an attached file was not kept', error)
        return { ok: false, why: 'failed' }
      }
    }
  )
  ipcMain.handle(ATTACHMENT_CHANNELS.look, (event, paths: unknown) => {
    assertAppRenderer(event.sender)
    const asked = Array.isArray(paths) ? paths.filter(isPath).slice(0, MOST_ATTACHMENTS) : []
    return desk.look(asked)
  })
  ipcMain.handle(ATTACHMENT_CHANNELS.open, (event, path: unknown) => {
    assertAppRenderer(event.sender)
    return isPath(path) ? desk.open(path) : null
  })
}
