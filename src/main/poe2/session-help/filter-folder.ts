import { readdir, readFile, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { withoutHiddenCharacters } from '../../../shared/poe2/hidden-characters'
import { FILTER_FILE, type FilterBase, type FilterTrouble } from '../../../shared/poe2/session-help'
import { findGameFolders, type PersonFolders } from '../game-files/allowed-folders'
import { GAME_SETTINGS_FILE, harmlessSettings } from '../game-files/file-rules'
import { decodeText, readInside, samePath } from '../game-files/folder-jail'
import { isMissing, whileHeld } from '../saved-data/held-files'
import { buildFileName, digestAt, digestOf, FileInTheWay, putFile } from '../to-game/game-file'
import { isOurs } from './filter-text'

/** The filters the person follows on the game's site, which the game itself downloads. */
const ONLINE = 'OnlineFilters'
const ONLINE_NAME = /^[A-Za-z0-9]{1,40}$/
const LONGEST_NAME = 60
const MOST_FILTERS = 60
const MOST_OF_A_NAME = 20

type Settings = { readonly file: string; readonly at: number }
export type FiltersThere = {
  readonly bases: readonly FilterBase[]
  /** The one the game was left with, when it says and is one of `bases`. */
  readonly inUse: string | null
  /** The game was left with the app's own. */
  readonly isOursInUse: boolean
  /** It was left with another one than the app's. False also when it does not say. */
  readonly isOtherInUse: boolean
  /** The app's was chosen, but the game says that what it loaded is another. */
  readonly hasFailed: boolean
  /** What the settings say of the filter, to tell a whole reading from one cut in the middle. */
  readonly said: string
  /** When the game last wrote its settings, and when the app's file last changed. */
  readonly saidAt: number | null
  readonly oursAt: number | null
  /** The app's file is there, as the app wrote it. */
  readonly hasOurs: boolean
}

const quietList = async (folder: string): Promise<string[]> => {
  try {
    return (await readdir(folder, { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map(({ name }) => name)
  } catch (error) {
    if (isMissing(error)) {
      return []
    }
    throw error
  }
}

const shown = (name: string): string => withoutHiddenCharacters(name).trim().slice(0, LONGEST_NAME)

const partsOf = (id: string): string[] => id.split('/')

export function filterFolder(person: PersonFolders) {
  const everyFolder = async (): Promise<string[]> =>
    (await findGameFolders(person))
      .filter(({ name }) => name.startsWith('game'))
      .map(({ real }) => real)

  async function settingsIn(folder: string): Promise<Settings | null> {
    const file = (await quietList(folder)).find((name) => GAME_SETTINGS_FILE.test(name))
    return file ? { file, at: (await stat(path.join(folder, file))).mtimeMs } : null
  }

  /** With one in Documents and one in OneDrive, the game writes in only one of them. */
  async function find(): Promise<{ folder: string; settings: Settings | null } | null> {
    const all = await Promise.all(
      (await everyFolder()).map(async (folder) => ({ folder, settings: await settingsIn(folder) }))
    )
    return all.toSorted((a, b) => (b.settings?.at ?? 0) - (a.settings?.at ?? 0))[0] ?? null
  }

  async function onlineName(folder: string, file: string): Promise<string> {
    const text = await readInside(folder, [ONLINE, file]).then(decodeText, () => '')
    return shown(/^#\s*name:(.*)$/im.exec(text.slice(0, 2_000))?.[1] ?? '') || file
  }

  async function look(): Promise<FiltersThere | null> {
    const found = await find()
    if (!found) {
      return null
    }
    const { folder, settings } = found
    const own = (await quietList(folder))
      .filter((name) => /\.filter$/i.test(name) && !name.startsWith('.'))
      .filter((name) => name.toLowerCase() !== FILTER_FILE.toLowerCase())
      .toSorted((a, b) => a.localeCompare(b))
    const online = (await quietList(path.join(folder, ONLINE))).filter((name) =>
      ONLINE_NAME.test(name)
    )
    const bases = [
      ...own.map((name) => ({ id: name, name: shown(name.replace(/\.filter$/i, '')) })),
      ...(await Promise.all(
        online.map(async (name) => ({
          id: `${ONLINE}/${name}`,
          name: await onlineName(folder, name)
        }))
      ))
    ].slice(0, MOST_FILTERS)
    const lines = settings
      ? harmlessSettings(
          decodeText(await whileHeld(() => readFile(path.join(folder, settings.file))))
        )
      : []
    const valueOf = (field: string): string | undefined =>
      lines.find((line) => line.startsWith(`${field}=`))?.slice(field.length + 1)
    const said = valueOf('item_filter')
    const oursAt = await stat(path.join(folder, FILTER_FILE)).then(
      ({ mtimeMs }) => mtimeMs,
      () => null
    )
    // The name of the filter it loaded. What it writes when none loads nobody saw yet.
    const loaded = valueOf('item_filter_loaded_successfully')
    const isNamed = (name: string | undefined, file: string): boolean =>
      name !== undefined &&
      [file, file.replace(/\.filter$/i, '')].some((one) => samePath(one, name))
    const isSaid = (file: string): boolean => isNamed(said, file)
    const isOtherLoaded = Boolean(loaded) && !isNamed(loaded, FILTER_FILE)
    return {
      bases,
      inUse: bases.find(({ id }) => isSaid(partsOf(id).at(-1) ?? id))?.id ?? null,
      isOursInUse: isSaid(FILTER_FILE),
      isOtherInUse: said !== undefined && said !== '' && !isSaid(FILTER_FILE),
      // Of the file before the last change it says nothing.
      hasFailed: isOtherLoaded && isSaid(FILTER_FILE) && oursAt !== null && settings!.at > oursAt,
      said: JSON.stringify([said, loaded]),
      saidAt: settings?.at ?? null,
      oursAt,
      hasOurs: isAsWritten(await ours(path.join(folder, FILTER_FILE)))
    }
  }

  type Ours = { readonly text: string; readonly digest: string }
  const isAsWritten = (one: Ours | 'other' | null): one is Ours => one !== null && one !== 'other'

  /** What the file of ours says now; `other` when it is not the app's, or no longer. */
  async function ours(place: string): Promise<Ours | 'other' | null> {
    const there = await whileHeld(() => digestAt(place))
    if (there === null || there === 'other') {
      return there
    }
    const bytes = await whileHeld(() => readFile(place))
    const text = bytes.toString('utf8')
    return isOurs(text) ? { text, digest: digestOf(bytes) } : 'other'
  }

  return {
    look,
    /** Only when the game last wrote its settings. */
    saidAt: async (): Promise<number | null> => (await find())?.settings?.at ?? null,
    /** Where the game keeps its files on this PC; null before it was ever opened here. */
    folder: async (): Promise<string | null> => (await find())?.folder ?? null,
    /** The person's own filter, only to be read. Null when it is no longer there. */
    async read(id: string): Promise<string | null> {
      const [found, there] = [await find(), await look()]
      if (!found || !there?.bases.some((base) => base.id === id)) {
        return null
      }
      return readInside(found.folder, partsOf(id)).then(decodeText, () => null)
    },
    /** The app's own file as it is now; null when it is not there as the app wrote it. */
    async readOurs(): Promise<string | null> {
      const found = await find()
      const now = found && (await ours(path.join(found.folder, FILTER_FILE)))
      return isAsWritten(now) ? now.text : null
    },
    async write(text: string): Promise<'same' | 'new' | 'changed' | FilterTrouble> {
      const found = await find()
      if (!found) {
        return 'no-folder'
      }
      const place = path.join(found.folder, FILTER_FILE)
      const now = await ours(place)
      if (now === 'other') {
        return 'taken'
      }
      if (now?.text === text) {
        return 'same'
      }
      try {
        await whileHeld(() => putFile(place, text, now?.digest ?? null))
        return now ? 'changed' : 'new'
      } catch (error) {
        if (error instanceof FileInTheWay) {
          return 'taken'
        }
        throw error
      }
    },
    /** A new filter for the person, which is theirs from then on: never over one that is there. Says the
     *  id it got. */
    async writeNew(name: string, text: string): Promise<string | FilterTrouble> {
      const found = await find()
      if (!found) {
        return 'no-folder'
      }
      const plain = buildFileName(withoutHiddenCharacters(name)).replace(/\.build$/, '')
      for (let n = 1; n <= MOST_OF_A_NAME; n += 1) {
        const file = `${plain}${n > 1 ? ` ${n}` : ''}.filter`
        try {
          await whileHeld(() => putFile(path.join(found.folder, file), text, null))
          return file
        } catch (error) {
          if (!(error instanceof FileInTheWay)) {
            throw error
          }
        }
      }
      return 'taken'
    },
    /** Takes back one it just made, by the digest of what it wrote. False when somebody changed it or
     *  the game was left with it: then it stays. */
    async removeNew(file: string, digest: string): Promise<boolean> {
      const [found, there] = [await find(), await look()]
      if (!found || !there || there.inUse === file || partsOf(file).length !== 1) {
        return false
      }
      const place = path.join(found.folder, file)
      const now = await whileHeld(() => digestAt(place))
      if (now === digest) {
        await whileHeld(() => rm(place, { force: true }))
      }
      return now === digest || now === null
    },
    /** Takes only what the app wrote, as it wrote it. */
    async remove(): Promise<void> {
      for (const folder of await everyFolder()) {
        const place = path.join(folder, FILTER_FILE)
        const now = await ours(place)
        if (isAsWritten(now)) {
          await whileHeld(() => rm(place, { force: true }))
        }
      }
    }
  }
}

export type FilterFolder = ReturnType<typeof filterFolder>
