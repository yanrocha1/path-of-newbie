import path from 'node:path'
import { stat } from 'node:fs/promises'
import { readWindowsProcessIdentityTable } from '../../windows/windows-process-table'

const GAME = /^PathOfExile[\w]*\.exe$/i
export const isGameName = (name: string): boolean => GAME.test(name)
const RECENT_MS = 15 * 60_000

/** Both games have programs of the same name; the first one, open, writes in its own log. */
async function isFirstGame(log: string | null): Promise<boolean> {
  if (!log) {
    return false
  }
  const first = path.join(path.dirname(log), '..', '..', 'Path of Exile', 'logs', 'Client.txt')
  const stats = await stat(first).catch(() => null)
  return stats !== null && Date.now() - stats.mtimeMs < RECENT_MS
}

/** By the names in the system's own list of open programs. Nothing is opened nor asked of the game. */
export async function isGameOpen(log: string | null): Promise<boolean | null> {
  try {
    const open = await readWindowsProcessIdentityTable()
    return open.some(({ name }) => isGameName(name)) && !(await isFirstGame(log))
  } catch {
    return null
  }
}
