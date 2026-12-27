import { readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { LiveState } from '../../../shared/poe2/live'
import { renameFileWithWindowsRetryAsync } from '../../../shared/file-write/windows-retry-file-operations'
import { isMissing, whileHeld } from '../saved-data/held-files'
import type { LogEvent, OddLine } from './log-lines'
import { stampOf } from './log-overlap'
import { isOfToday, missedTime, nextTime, playedOn, type PlayTime } from './play-time'
import type { Rebuilt } from './rebuilt'

const FILE = 'poe2-play-time.json'
const MINUTE_MS = 60_000
/** Between two looks: longer than this the computer slept, and nobody played. */
const SLEPT_MS = 30_000
/** While the game is open it is kept once a minute; what came later was not seen. */
const UNSEEN_MS = 1.5 * MINUTE_MS

type Now = {
  readonly isOpen: boolean
  /** When the game last wrote in its log; null without one. */
  readonly writtenAt: number | null
  /** Milliseconds that never go back. */
  readonly tick: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const isLevelTime = (value: unknown): boolean =>
  isRecord(value) &&
  Number.isInteger(value.level) &&
  (value.ms === null || (typeof value.ms === 'number' && value.ms >= 0))
const isStamp = (value: unknown): boolean =>
  value === null || (typeof value === 'string' && /^\d{4}(\/\d\d){2} \d\d(:\d\d){2}$/.test(value))

function read(text: string): PlayTime | null {
  const saved: unknown = JSON.parse(text)
  return isRecord(saved) &&
    saved.version === 1 &&
    typeof saved.at === 'number' &&
    isStamp(saved.from) &&
    isStamp(saved.today) &&
    isRecord(saved.levels) &&
    Object.values(saved.levels).every(isLevelTime)
    ? (saved as PlayTime)
    : null
}

/** For how long the person is at this level, and since when they play today. It only stands still while
 *  the game is closed, and nothing here may ever stop the following of the game. */
export class PlayClock {
  private time: PlayTime | null = null
  private isLoaded = false
  private isHeld = false
  private loose = 0
  private lines: (LogEvent | OddLine)[] = []
  private last: { readonly tick: number; readonly isOpen: boolean } | null = null
  private saved = ''

  constructor(private readonly folder: string) {}

  /** What the log said since the last look. */
  hear(lines: readonly (LogEvent | OddLine)[]): void {
    this.lines = [...this.lines, ...lines]
  }

  async look({ isOpen, writtenAt, tick }: Now, rebuilt: Rebuilt | null, now = new Date()) {
    const { lines, last } = this
    if (!(await this.load())) {
      return
    }
    this.lines = []
    const kept: PlayTime = this.time ?? {
      version: 1,
      at: now.getTime(),
      from: null,
      today: null,
      levels: {}
    }
    const until = isOpen ? now.getTime() : Math.min(writtenAt ?? now.getTime(), now.getTime())
    const elapsed = last && tick - last.tick
    const played = last
      ? last.isOpen && isOpen && elapsed !== null && elapsed <= SLEPT_MS
        ? elapsed
        : 0
      : writtenAt !== null && writtenAt > kept.at + UNSEEN_MS
        ? missedTime(kept.at, until, lines)
        : 0
    this.last = { tick, isOpen }
    const [day, stamp] = [stampOf(now).slice(0, 10), stampOf(now)]
    const firstToday =
      lines.find(({ at }) => at.startsWith(day) && at <= stamp && at >= (kept.from ?? ''))?.at ??
      null
    const next = nextTime(kept, this.loose, { now, isOpen, until, played, firstToday, rebuilt })
    this.time = next.time
    this.loose = next.loose
    await this.keep(isOpen)
  }

  part(rebuilt: Rebuilt | null, now = new Date()): Pick<LiveState, 'playTime'> {
    const character = playedOn(rebuilt)
    const own = character && this.time?.levels[character.key]
    const ms = own && own.level === character.level ? own.ms : null
    const today = this.time?.today ?? null
    const since = isOfToday(today, now) ? today.slice(11, 16) : null
    return ms === null && since === null
      ? {}
      : {
          playTime: {
            level: ms === null ? null : Math.floor(ms / MINUTE_MS),
            since,
            isOpen: this.last?.isOpen ?? false
          }
        }
  }

  /** The person had what the app knows of them erased: from here on it begins anew. */
  async forget(now = new Date()): Promise<boolean> {
    this.reset()
    this.isLoaded = true
    this.time = { version: 1, at: now.getTime(), from: stampOf(now), today: null, levels: {} }
    return this.keep(false)
  }

  /** Not followed any more: not even a file stays. */
  async erase(): Promise<void> {
    this.reset()
    this.isLoaded = false
    this.time = null
    const file = path.join(this.folder, FILE)
    for (const one of [`${file}.tmp`, file]) {
      await rm(one, { force: true, maxRetries: 5, retryDelay: 100 })
    }
  }

  private reset(): void {
    this.loose = 0
    this.lines = []
    this.last = null
    this.saved = ''
  }

  /** False while another program holds the file: written over then, what was kept would be lost. */
  private async load(): Promise<boolean> {
    if (this.isLoaded) {
      return true
    }
    try {
      const file = path.join(this.folder, FILE)
      // The next look is a second away: only the first one waits for whoever holds it.
      const waits = this.isHeld ? [] : undefined
      this.time = read(await whileHeld(() => readFile(file, 'utf8'), waits))
    } catch (error) {
      // None yet, or a spoiled one: it begins anew.
      if (!isMissing(error) && !(error instanceof SyntaxError)) {
        this.isHeld = true
        return false
      }
    }
    this.isLoaded = true
    return true
  }

  /** Once a minute while the game is open, and when it is opened, closed, or a level is reached. */
  private async keep(isOpen: boolean): Promise<boolean> {
    const { time } = this
    if (!time) {
      return true
    }
    const levels = Object.entries(time.levels).map(([key, { level }]) => [key, level])
    const minute = isOpen ? Math.floor(time.at / MINUTE_MS) : null
    const mark = JSON.stringify([isOpen, minute, time.from, time.today, levels])
    if (mark === this.saved) {
      return true
    }
    const file = path.join(this.folder, FILE)
    try {
      await writeFile(`${file}.tmp`, JSON.stringify(time))
      await renameFileWithWindowsRetryAsync(`${file}.tmp`, file)
      this.saved = mark
      return true
    } catch (error) {
      console.error('[poe2] the time played was not kept', (error as NodeJS.ErrnoException).code)
      return false
    }
  }
}
