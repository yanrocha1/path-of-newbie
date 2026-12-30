import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, powerMonitor } from 'electron'

/** There while the app is open. Left behind, the app did not get to close. */
export const OPEN_MARK_FILE = 'poe2-open.json'
/** The clock may be set again by a moment while Windows starts. */
const START_SLACK_MS = 30_000

let isBroken = false
/** A failure that closes the app goes through the same end as the person's own close. */
export function noteFatalFailure(): void {
  isBroken = true
}

function leftBehind(file: string): number | null {
  try {
    const { at } = Object(JSON.parse(readFileSync(file, 'utf8')))
    return typeof at === 'number' && Number.isFinite(at) ? at : null
  } catch {
    return null
  }
}

/** When the app was last open, if it then closed by itself. A PC that was turned off since took the app
 *  along, and that is no failure of ours. */
export function openMark(
  folder: string,
  now = Date.now(),
  startOfPc = Date.now() - os.uptime() * 1000
): { crashedAt: number | null; clear: () => void } {
  const file = path.join(folder, OPEN_MARK_FILE)
  const at = leftBehind(file)
  try {
    mkdirSync(folder, { recursive: true })
    writeFileSync(file, JSON.stringify({ at: now }))
  } catch {
    // Without the mark the next opening offers nothing, which is all this is for.
  }
  return {
    crashedAt: at !== null && at + START_SLACK_MS >= startOfPc && at <= now ? at : null,
    clear: () => rmSync(file, { force: true })
  }
}

/** Clears the mark in every end the person or Windows asks for. */
export function watchForClosing(folder: string): number | null {
  const { crashedAt, clear } = openMark(folder)
  const ended = (code: number): void => {
    if (code === 0 && !isBroken) {
      try {
        clear()
      } catch {
        // Held by an antivirus: the worst is one offer too many.
      }
    }
  }
  app.on('quit', (_event, code) => ended(code))
  process.on('exit', ended)
  powerMonitor.on('shutdown', () => ended(0))
  app.on('browser-window-created', (_event, window) => window.on('session-end', () => ended(0)))
  return crashedAt
}
