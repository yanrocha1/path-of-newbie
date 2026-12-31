import { randomUUID } from 'node:crypto'
import { lstat, open, readdir, readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { Poe2BuildError, type Poe2FoundBuild } from '../../../shared/poe2/build'
import { MAX_PLANNER_FILE_BYTES, MAX_POB_XML_BYTES } from './build-limits'
import { readPlannerFile } from './planner-file'
import type { PlannerGameData } from './planner-game-data'
import { isOnThisPc, readBuildFile, type BuildFile } from './pob-file'

const POB_FOLDER = 'Path of Building (PoE2)'
/** Where the game's own planner reads its builds, inside the person's documents. */
export const PLANNER_FOLDERS = ['My Games', 'Path of Exile 2', 'BuildPlanner'] as const
const MAX_DEPTH = 4
const MAX_ENTRIES = 2_000
const MAX_SHOWN = 100
/** The build's first element is at the top; the rest of the file is not needed for a list. */
const HEAD_BYTES = 4_096
const MAX_SETTINGS_BYTES = 1024 * 1024
const MAX_TAG_LENGTH = 8_192

/** Every place Windows may keep the person's documents, OneDrive's included. */
export function documentFolders(input: {
  documents: string
  homes: readonly string[]
  env: NodeJS.ProcessEnv
}): string[] {
  const { env, homes } = input
  const roots = [
    env.OneDrive,
    env.OneDriveConsumer,
    env.OneDriveCommercial,
    ...homes.map((home) => path.join(home, 'OneDrive')),
    ...homes
  ]
  const folders = roots
    .filter((root) => root !== undefined && path.isAbsolute(root))
    .flatMap((root) => ['Documents', 'Documentos'].map((name) => path.join(String(root), name)))
  const byPlace = new Map<string, string>()
  for (const folder of [input.documents, ...folders]) {
    const place = path.resolve(folder).toLowerCase()
    byPlace.set(place, byPlace.get(place) ?? folder)
  }
  return [...byPlace.values()]
}

function attribute(tag: string, name: string): string {
  const value = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? ''
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
}

/** The first such tag, found in one pass however broken the file is. */
function firstTag(xml: string, name: string): string {
  const at = xml.search(new RegExp(`<${name}\\s`))
  const end = at < 0 ? -1 : xml.indexOf('>', at)
  return end < 0 || end - at > MAX_TAG_LENGTH ? '' : xml.slice(at, end + 1)
}

/** A folder that is a link could lead anywhere on the PC. */
async function isRealFolder(folder: string): Promise<boolean> {
  try {
    return (await lstat(folder)).isDirectory()
  } catch {
    return false
  }
}

/** Where Path of Building saves: its own folder, or the one picked in its options. That file also
 *  holds the person's accounts, so only this one value ever leaves this function. */
async function buildsFolder(pobFolder: string): Promise<string> {
  const usual = path.join(pobFolder, 'Builds')
  try {
    const settings = path.join(pobFolder, 'Settings.xml')
    if ((await stat(settings)).size > MAX_SETTINGS_BYTES) {
      return usual
    }
    const picked = attribute(firstTag(await readFile(settings, 'utf8'), 'Misc'), 'buildPath')
    return picked && isOnThisPc(picked) ? path.normalize(picked) : usual
  } catch {
    return usual
  }
}

async function readHead(file: string): Promise<string> {
  const handle = await open(file, 'r')
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0)
    return buffer.toString('utf8', 0, bytesRead)
  } finally {
    await handle.close()
  }
}

type FoundFile = Omit<Poe2FoundBuild, 'id'> & { file: string }

function nameAndPlace(file: string, root: string): Pick<FoundFile, 'file' | 'name' | 'folder'> {
  const folder = path.relative(root, path.dirname(file))
  return {
    file,
    name: path.basename(file, path.extname(file)).slice(0, 120),
    folder: folder ? folder.split(path.sep).join(' / ').slice(0, 120) : null
  }
}

async function describe(file: string, root: string): Promise<FoundFile | null> {
  try {
    const info = await stat(file)
    if (info.size > MAX_POB_XML_BYTES) {
      return null
    }
    const head = await readHead(file)
    const build = firstTag(head, 'Build')
    // Path of Building for the first game writes another name here.
    if (!build || !head.includes('<PathOfBuilding2')) {
      return null
    }
    const level = Number.parseInt(attribute(build, 'level'), 10)
    const named = (name: string): string | null => {
      const value = attribute(build, name).slice(0, 40)
      return value && value !== 'None' ? value : null
    }
    return {
      ...nameAndPlace(file, root),
      origin: 'path-of-building',
      changedAt: info.mtimeMs,
      level: Number.isInteger(level) && level > 0 && level <= 100 ? level : null,
      className: named('className'),
      ascendancy: named('ascendClassName')
    }
  } catch {
    return null
  }
}

/** The game's planner writes no level, and its class only as an id. */
async function describePlanner(
  file: string,
  root: string,
  data: () => Promise<PlannerGameData>
): Promise<FoundFile | null> {
  try {
    const info = await stat(file)
    if (info.size > MAX_PLANNER_FILE_BYTES) {
      return null
    }
    const { ascendancy } = readPlannerFile(await readFile(file, 'utf8'))
    const who = ascendancy ? (await data()).ascendancies.get(ascendancy) : undefined
    return {
      ...nameAndPlace(file, root),
      origin: 'game-planner',
      changedAt: info.mtimeMs,
      level: null,
      className: who?.className ?? null,
      ascendancy: who?.ascendancy ?? null
    }
  } catch {
    return null
  }
}

/** Real files only: a link could lead anywhere on the PC. */
async function filesIn(root: string, ending: RegExp): Promise<string[]> {
  const files: string[] = []
  let left = MAX_ENTRIES
  const look = async (folder: string, depth: number): Promise<void> => {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      left -= 1
      if (left < 0) {
        return
      }
      const place = path.join(folder, entry.name)
      if (entry.isDirectory() && depth < MAX_DEPTH) {
        await look(place, depth + 1)
      } else if (entry.isFile() && ending.test(entry.name)) {
        files.push(place)
      }
    }
  }
  await look(root, 0)
  return files
}

/** Only as many as are shown, so which ones cannot depend on their names. */
async function newest(files: readonly string[]): Promise<string[]> {
  const dated = await Promise.all(
    files.map(async (file) => ({ file, at: (await stat(file).catch(() => null))?.mtimeMs ?? 0 }))
  )
  return dated
    .toSorted((a, b) => b.at - a.at)
    .slice(0, MAX_SHOWN)
    .map(({ file }) => file)
}

/** The builds Path of Building and the game's planner keep on this PC. It only reads, and only when
 *  a screen that shows them asks. The window gets a name for each, never where it is. */
export class FoundBuilds {
  private readonly files = new Map<string, string>()

  constructor(
    private readonly documents: () => readonly string[],
    private readonly plannerData: () => Promise<PlannerGameData>
  ) {}

  /** Null for a link anywhere on the way, and for a folder of another PC. */
  private async realRoot(folders: readonly string[]): Promise<string | null> {
    for (const folder of folders) {
      if (!(await isRealFolder(folder))) {
        return null
      }
    }
    const real = await realpath(folders.at(-1) ?? '').catch(() => null)
    return real !== null && isOnThisPc(real) ? real : null
  }

  async list(): Promise<Poe2FoundBuild[]> {
    const pobRoots = new Set<string>()
    const plannerRoots = new Set<string>()
    for (const documents of this.documents().filter(isOnThisPc)) {
      const pobFolder = path.join(documents, POB_FOLDER)
      const pobRoot = await this.realRoot([pobFolder, await buildsFolder(pobFolder)])
      const plannerRoot = await this.realRoot(
        PLANNER_FOLDERS.map((_, index) =>
          path.join(documents, ...PLANNER_FOLDERS.slice(0, index + 1))
        )
      )
      if (pobRoot) {
        pobRoots.add(pobRoot)
      }
      if (plannerRoot) {
        plannerRoots.add(plannerRoot)
      }
    }
    const found: (FoundFile | null)[] = []
    for (const root of pobRoots) {
      const files = await filesIn(root, /\.xml$/i)
      found.push(...(await Promise.all(files.map((file) => describe(file, root)))))
    }
    for (const root of plannerRoots) {
      // One at a time: each is read whole.
      for (const file of await newest(await filesIn(root, /\.build$/i))) {
        found.push(await describePlanner(file, root, this.plannerData))
      }
    }
    this.files.clear()
    return found
      .flatMap((each) => each ?? [])
      .toSorted((a, b) => b.changedAt - a.changedAt)
      .slice(0, MAX_SHOWN)
      .map(({ file, ...shown }) => {
        const id = randomUUID()
        this.files.set(id, file)
        return { id, ...shown }
      })
  }

  /** What is in the file behind a listed name. Anything not listed is refused, and so is a file that
   *  became a link, or whose folder did, after it was listed. */
  async read(id: unknown): Promise<BuildFile & { file: string; made?: number }> {
    const file = typeof id === 'string' ? this.files.get(id) : undefined
    if (!file) {
      throw new Poe2BuildError('invalid-code', 'not a listed build')
    }
    const read = await readBuildFile(file)
    const made = await stat(file).then(
      ({ mtimeMs }) => ({ made: mtimeMs }),
      () => ({})
    )
    return { ...read, ...made, file }
  }
}
