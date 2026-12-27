import { randomUUID } from 'node:crypto'
import { readdir, readFile, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { runProcess } from '@orca/process-host'
import type { KeyProviderId } from '../../../shared/poe2/api-keys/providers'
import { readWindowsProcessIdentityTableFresh } from '../../windows/windows-process-table'

/** OpenCode 2.x may leave a service running after an answer, noted in its state folder, and whoever
 *  opens with the same folder goes on with that service, its key and its settings. So each opening
 *  with a key has a folder of its own here, and what is noted there ends with the opening. */
export const KEY_STATE_FOLDER = 'poe2-key-state'

/** A service notes itself only a moment after it began. */
const LATE_MS = 2_000
/** Clocks of the file and of the process are not the same one. */
const SAME_MOMENT_MS = 5_000

const open = new Map<string, KeyProviderId>()

export function openKeyState(appData: string, provider: KeyProviderId): string {
  const folder = path.join(appData, KEY_STATE_FOLDER, `${provider}-${randomUUID()}`)
  open.set(folder, provider)
  return folder
}

/** The number may be another program's by now: only an OpenCode older than the note is it. */
async function isTheService(pid: number, notedAtMs: number): Promise<boolean> {
  if (process.platform === 'win32') {
    const row = (await readWindowsProcessIdentityTableFresh()).find((each) => each.pid === pid)
    return (
      row !== undefined &&
      /^opencode/i.test(row.name) &&
      (row.creationTimeMs === undefined || row.creationTimeMs <= notedAtMs + SAME_MOMENT_MS)
    )
  }
  const { stdout } = await runProcess({
    program: 'ps',
    args: ['-p', String(pid), '-o', 'args=']
  })
  return /^opencode/i.test(path.basename(stdout.trim().split(' ')[0] ?? ''))
}

async function endServices(folder: string): Promise<void> {
  const noted = path.join(folder, 'opencode')
  const files = await readdir(noted).catch(() => [])
  for (const file of files.filter((name) => /^service.*\.json$/.test(name))) {
    try {
      const whole = path.join(noted, file)
      const { pid }: { pid?: unknown } = JSON.parse(await readFile(whole, 'utf8'))
      if (
        typeof pid === 'number' &&
        Number.isInteger(pid) &&
        pid > 0 &&
        (await isTheService(pid, (await stat(whole)).mtimeMs))
      ) {
        process.kill(pid, 'SIGKILL')
      }
    } catch {
      // It had already ended.
    }
  }
}

async function closeFolder(folder: string): Promise<void> {
  await endServices(folder)
  await wait(LATE_MS, undefined, { ref: false })
  await endServices(folder)
  try {
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    open.delete(folder)
  } catch (error) {
    // The next opening of the app takes it away.
    console.error('[poe2] a state folder of a key stayed', (error as NodeJS.ErrnoException).code)
  }
}

/** The end of an opening: the folder in its environment, when it is one of these. */
export async function closeKeyState(folder: string | undefined): Promise<void> {
  if (folder && path.basename(path.dirname(folder)) === KEY_STATE_FOLDER) {
    await closeFolder(folder)
  }
}

/** The key was changed or erased: nothing opened with it goes on. */
export async function closeKeyStatesOf(provider: KeyProviderId): Promise<void> {
  await Promise.all(
    [...open].flatMap(([folder, whose]) => (whose === provider ? [folder] : [])).map(closeFolder)
  )
}

/** What a stop of the app or of the PC left behind, and at the end of the app everything. */
export async function closeEveryKeyState(appData: string, mayWait = true): Promise<void> {
  const root = path.join(appData, KEY_STATE_FOLDER)
  const folders = (await readdir(root).catch(() => []))
    .map((name) => path.join(root, name))
    // At the start: one just opened is not a leftover.
    .filter((folder) => !mayWait || !open.has(folder))
  await Promise.all(folders.map(mayWait ? closeFolder : endServices))
}
