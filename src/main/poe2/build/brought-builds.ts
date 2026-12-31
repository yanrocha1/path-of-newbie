import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Poe2BuildError, type Poe2BroughtBuild } from '../../../shared/poe2/build'
import { MAX_PLANNER_FILE_BYTES } from './build-limits'
import { readPlannerFile } from './planner-file'
import type { PlannerGameData } from './planner-game-data'
import { factsOfText, oneLine } from './part-files'
import type { BuildFile } from './pob-file'

export const BROUGHT_BUILDS_FOLDER = 'poe2-brought-builds'
/** A few guides of five phases, some with two endings; the oldest leave. */
const MOST_KEPT = 30
const FILE = /^(\d{1,16})-([0-9a-f-]{36})\.json$/

type Kept = {
  readonly fileName: string
  readonly site: string
  /** The page that gave it, as in `guideOfPage`; empty when it is not known. */
  readonly guide: string
  readonly text: string
  readonly made?: number
}

function keptIn(value: unknown): Kept | null {
  const { fileName, site, text, guide, made }: Partial<Record<keyof Kept, unknown>> =
    value && typeof value === 'object' ? value : {}
  return typeof fileName === 'string' && typeof site === 'string' && typeof text === 'string'
    ? {
        fileName,
        site,
        text,
        guide: typeof guide === 'string' ? guide : '',
        ...(typeof made === 'number' && { made })
      }
    : null
}

/** The builds that came by a guide's own export button. All stay, so that whoever brought more than
 *  one variant can change their mind without going back to the site. */
export class BroughtBuilds {
  private readonly folder: string
  private turn: Promise<unknown> = Promise.resolve()

  constructor(
    userDataDir: string,
    private readonly plannerData: () => Promise<PlannerGameData>,
    private readonly now: () => number = Date.now
  ) {
    this.folder = path.join(userDataDir, BROUGHT_BUILDS_FOLDER)
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = this.turn.then(work, work)
    this.turn = done.catch(() => undefined)
    return done
  }

  /** Newest first. */
  private async files(): Promise<{ file: string; at: number; id: string }[]> {
    const names = await readdir(this.folder).catch(() => [])
    return names
      .flatMap((file) => {
        const [, at, id] = FILE.exec(file) ?? []
        return at && id ? [{ file, at: Number(at), id }] : []
      })
      .toSorted((a, b) => b.at - a.at)
  }

  private async kept(file: string): Promise<Kept | null> {
    try {
      const saved = keptIn(JSON.parse(await readFile(path.join(this.folder, file), 'utf8')))
      return saved && saved.text.length <= MAX_PLANNER_FILE_BYTES ? saved : null
    } catch {
      return null
    }
  }

  private async describe(
    { id, at }: { id: string; at: number },
    kept: Kept
  ): Promise<Poe2BroughtBuild | null> {
    try {
      return {
        ...factsOfText({ ...kept, id }, await this.plannerData()),
        at,
        site: oneLine(kept.site),
        gems: readPlannerFile(kept.text).skills.length
      }
    } catch {
      return null
    }
  }

  list(): Promise<Poe2BroughtBuild[]> {
    return this.inTurn(async () => {
      const shown: Poe2BroughtBuild[] = []
      for (const one of await this.files()) {
        const kept = await this.kept(one.file)
        const build = kept && (await this.describe(one, kept))
        if (build) {
          shown.push(build)
        }
      }
      return shown
    })
  }

  /** Throws when it is no build of the game's planner. The same file brought again takes the place of
   *  the one before it, and is still of the guide that gave it. */
  add(kept: Omit<Kept, 'guide'> & Partial<Kept>): Promise<string> {
    return this.inTurn(async () => {
      readPlannerFile(kept.text)
      const before = await this.files()
      let { site, guide = '' } = kept
      for (const { file } of before) {
        const older = await this.kept(file)
        if (older?.text === kept.text) {
          site ||= older.site
          guide ||= older.guide
          await rm(path.join(this.folder, file), { force: true })
        }
      }
      await mkdir(this.folder, { recursive: true })
      const id = randomUUID()
      // Two in the same moment still have an order.
      const at = Math.max(this.now(), (before[0]?.at ?? 0) + 1)
      const file = path.join(this.folder, `${at}-${id}.json`)
      await writeFile(`${file}.tmp`, JSON.stringify({ ...kept, site, guide }), 'utf8')
      await rename(`${file}.tmp`, file)
      for (const old of (await this.files()).slice(MOST_KEPT)) {
        await rm(path.join(this.folder, old.file), { force: true })
      }
      return id
    })
  }

  /** Only one of the ids the list gave. */
  read(id: unknown): Promise<BuildFile & Kept> {
    return this.inTurn(async () => {
      const found = (await this.files()).find((one) => one.id === id)
      const kept = found && (await this.kept(found.file))
      if (!kept) {
        throw new Poe2BuildError('invalid-code', 'not a brought build')
      }
      return kept
    })
  }

  /** Every file as it came. */
  texts(): Promise<readonly Kept[]> {
    return this.inTurn(async () => {
      const all = await Promise.all((await this.files()).map(({ file }) => this.kept(file)))
      return all.flatMap((one) => one ?? [])
    })
  }
}
