import { readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { renameFileWithWindowsRetryAsync } from '../../../shared/file-write/windows-retry-file-operations'
import type { LiveState } from '../../../shared/poe2/live'
import { isMissing, whileHeld } from '../saved-data/held-files'
import type { DeathLine } from './log-lines'
import type { LogNote } from './log-notes'
import { stampOf } from './log-overlap'
import { isToldWho, nextMaps, NO_MAPS_KEPT, readMaps, type MapsKept } from './map-runs'
import type { Rebuilt } from './rebuilt'

const FILE = 'poe2-last-maps.json'
const MINUTE_MS = 60_000
/** Older than this, it is of another day of play. */
const RECENT_MS = 12 * 60 * MINUTE_MS
const MOST_TOLD = 5

/** The last maps of the endgame, only on this PC: how long each took and how many times they died. */
export class LastMaps {
  private kept: MapsKept | null = null
  private lines: (LogNote | DeathLine)[] = []
  private saved = ''

  constructor(private readonly folder: string) {}

  hear(notes: readonly LogNote[], deaths: readonly DeathLine[]): void {
    // Of the same second, they died before they came back elsewhere.
    this.lines = [...this.lines, ...deaths, ...notes]
  }

  async look(rebuilt: Rebuilt | null, now = new Date()): Promise<void> {
    this.kept ??= await this.load()
    if (!this.kept) {
      return
    }
    // The clock was set back: what comes now would look like something counted already.
    const isAhead = (this.kept.upTo ?? '') > stampOf(new Date(now.getTime() + MINUTE_MS))
    const before = isAhead ? { ...this.kept, upTo: null, inside: null } : this.kept
    this.kept = nextMaps(before, this.lines, rebuilt)
    this.lines = []
    await this.keep()
  }

  /** Only those they already left, the last one first. */
  part(rebuilt: Rebuilt | null, now = new Date()): Pick<LiveState, 'maps'> {
    if (rebuilt?.doubt && !isToldWho(rebuilt)) {
      return {}
    }
    const since = stampOf(new Date(now.getTime() - RECENT_MS))
    const current = rebuilt?.current ?? null
    const maps = (this.kept?.runs ?? [])
      .filter(
        ({ id, of, at }) =>
          id !== this.kept?.inside?.id && at >= since && (of ?? current) === current
      )
      .slice(-MOST_TOLD)
      .toReversed()
      .map(({ level, ms, deaths }) => ({
        level,
        minutes: ms === null ? null : Math.floor(ms / MINUTE_MS),
        deaths
      }))
    return maps.length > 0 ? { maps } : {}
  }

  /** The person had what the app knows of them erased: nothing from before is read again. */
  forget(now = new Date()): Promise<boolean> {
    this.lines = []
    this.kept = { ...NO_MAPS_KEPT, upTo: stampOf(now) }
    return this.keep()
  }

  async erase(): Promise<void> {
    this.lines = []
    this.kept = null
    this.saved = ''
    const file = path.join(this.folder, FILE)
    for (const one of [`${file}.tmp`, file]) {
      await rm(one, { force: true, maxRetries: 5, retryDelay: 100 })
    }
  }

  /** Null while another program holds the file: written over then, what was kept would be lost. */
  private async load(): Promise<MapsKept | null> {
    try {
      return readMaps(await whileHeld(() => readFile(path.join(this.folder, FILE), 'utf8'), []))
    } catch (error) {
      return isMissing(error) || error instanceof SyntaxError ? NO_MAPS_KEPT : null
    }
  }

  private async keep(): Promise<boolean> {
    const text = JSON.stringify(this.kept)
    if (text === this.saved || text === JSON.stringify(NO_MAPS_KEPT)) {
      return true
    }
    const file = path.join(this.folder, FILE)
    try {
      await writeFile(`${file}.tmp`, text)
      await renameFileWithWindowsRetryAsync(`${file}.tmp`, file)
      this.saved = text
      return true
    } catch (error) {
      console.error('[poe2] the last maps were not kept', (error as NodeJS.ErrnoException).code)
      return false
    }
  }
}
