import { mkdir, rename } from 'node:fs/promises'
import path from 'node:path'
import { profileStateDatabaseBackupsAsync } from '../../persistence/profile-state/backup/profile-state-backup-path'
import { profileStateAuthorityMarkerPath } from '../../persistence/profile-state/database/profile-state-authority-marker'
import { profileStateJsonExportPaths } from '../../persistence/profile-state/legacy-json/profile-state-export-path'
import { POE2_BUILD_STORAGE_FILE } from '../build/kept-list'
import { PATHS_FOLDER, PRISTINE } from '../paths/path-files'
import { isFileWhole } from './file-checks'
import { copyWhole, isDiskFull, isThere, replaceWith, whileHeld } from './held-files'
import {
  copiesFolder,
  copyWith,
  dropHalves,
  dropOldCopies,
  makeCopy,
  newestAccounts,
  withSides
} from './safe-copies'
import {
  FIRST,
  readSafeState,
  SAFE_FOLDER,
  saveSafeState,
  type Aside,
  type SafeState
} from './safe-state'
import {
  accountsFiles,
  at,
  besideBuild,
  CHOICES_FILE,
  OFF_WHEN_DAMAGED,
  OF_ONE_BUILD,
  otherBuildsFiles,
  PART_OF
} from './saved-files'
import { isOlderThan } from './version-order'

/** What only the person can decide before anything is opened. */
export type Worry = 'newer-data' | 'no-room' | 'not-copied' | 'held'
export type Decision = 'again' | 'open' | 'close'

export type SavedDataOptions = {
  readonly folder: string
  readonly version: string
  readonly ask: (worry: Worry, version: string | null) => Promise<Decision>
  readonly now?: () => Date
}

const ASIDE = 'aside'

const placeAside = (file: string, when: Date): string => `${ASIDE}/${when.getTime()}/${file}`

/** Moves it, and what a database has beside it, out of the way of whoever would write over it. The
 *  file itself goes last: a stop before that finds it again on the next opening. */
async function putAside(
  folder: string,
  file: string,
  kept: string,
  move: (from: string, to: string) => Promise<void> = (from, to) => rename(from, to)
): Promise<void> {
  const target = at(path.join(folder, SAFE_FOLDER), kept)
  await mkdir(path.dirname(target), { recursive: true })
  const [, ...sides] = withSides(file)
  for (const one of sides) {
    if (await isThere(at(folder, one))) {
      await whileHeld(() => rename(at(folder, one), `${target}${one.slice(file.length)}`))
    }
  }
  await whileHeld(() => move(at(folder, file), target))
}

/** The sides first: beside the older database they would be of another one. */
async function takeBack(folder: string, file: string, from: string): Promise<void> {
  const [, ...sides] = withSides(from)
  for (const side of sides) {
    if (await isThere(side)) {
      await replaceWith(side, at(folder, `${file}${side.slice(from.length)}`))
    }
  }
  await replaceWith(from, at(folder, file))
}

const inCopy = (folder: string, copy: string, file: string): string =>
  at(path.join(copiesFolder(folder), copy), file)

const isBuild = (file: string): boolean => path.basename(file) === POE2_BUILD_STORAGE_FILE

/** The accepted swaps, the plan and what is followed are of one build: the app removes them once it is
 *  gone, and those of another build say nothing of this one. They go first, as a stop repeats it all. */
async function bringWhatIsOfTheBuild(
  folder: string,
  { build, copy }: { build: string; copy: string },
  apart: readonly string[],
  when: Date
): Promise<void> {
  for (const file of OF_ONE_BUILD.map((name) => besideBuild(build, name))) {
    const from = inCopy(folder, copy, file)
    if (
      isBuild(file) ||
      apart.includes(file) ||
      !(await isThere(from)) ||
      !(await isFileWhole(path.basename(file), from))
    ) {
      continue
    }
    if (await isThere(at(folder, file))) {
      await putAside(folder, file, placeAside(file, when))
    }
    await takeBack(folder, file, from)
  }
}

/** What the person asked for before the app closed. Each file is whole before and after its turn, so
 *  a stop in the middle only repeats it. */
async function goBack(folder: string, state: SafeState, when: Date): Promise<SafeState> {
  let now = state
  for (const { file, copy } of state.goBack) {
    const from = inCopy(folder, copy, file)
    if (await isThere(from)) {
      if (isBuild(file)) {
        const apart = state.goBack.map((one) => one.file)
        await bringWhatIsOfTheBuild(folder, { build: file, copy }, apart, when)
      }
      if (await isThere(at(folder, file))) {
        await putAside(folder, file, placeAside(file, when))
      }
      await takeBack(folder, file, from)
    }
    now = {
      ...now,
      goBack: now.goBack.filter((one) => one.file !== file),
      aside: now.aside.filter((one) => one.file !== file)
    }
    await saveSafeState(folder, now)
  }
  return now
}

/** The app does not open without this one. The bad one is replaced in one step: with it only gone, a
 *  stop here would leave Orca refusing to begin, as it does while anything says there was one. */
async function bringAccountsBack(
  folder: string,
  file: string,
  kept: string,
  copy: string | null
): Promise<boolean> {
  const mine = at(folder, file)
  const from = await newestAccounts(folder, file, copy)
  if (from) {
    await putAside(folder, file, kept, copyWhole)
    await takeBack(folder, file, from)
    return true
  }
  const dataFile = path.join(path.dirname(mine), 'orca-data.json')
  const evidence = [
    profileStateAuthorityMarkerPath(mine),
    ...profileStateJsonExportPaths(dataFile),
    ...(await profileStateDatabaseBackupsAsync(mine)).map((backup) => backup.path)
  ]
  for (const one of evidence) {
    if (await isThere(one)) {
      await whileHeld(() => rename(one, `${one}.set-aside`))
    }
  }
  await putAside(folder, file, kept)
  return false
}

/** The guide's own build, kept apart since the first accepted swap: with it in the place of the damaged
 *  one, the build and its other paths are still found. */
async function wholeOriginal(folder: string, file: string): Promise<string | null> {
  if (!isBuild(file)) {
    return null
  }
  const original = at(
    folder,
    besideBuild(file, `${PATHS_FOLDER}/${PRISTINE}/${POE2_BUILD_STORAGE_FILE}`)
  )
  return (await isThere(original)) && (await isFileWhole(POE2_BUILD_STORAGE_FILE, original))
    ? original
    : null
}

/** One that does not open leaves the others alone. What cannot be read now stays where it is. */
async function setBadAside(
  folder: string,
  state: SafeState,
  isNewer: boolean,
  made: string | null,
  when: Date
): Promise<SafeState> {
  let now = state
  const accounts = await accountsFiles(folder)
  for (const file of [...Object.keys(PART_OF), ...(await otherBuildsFiles(folder)), ...accounts]) {
    const mine = at(folder, file)
    if (OFF_WHEN_DAMAGED.includes(file) || !(await isThere(mine))) {
      continue
    }
    if (await whileHeld(() => isFileWhole(path.basename(file), mine))) {
      continue
    }
    console.error('[poe2] a saved file did not open and was put aside', path.basename(file))
    const kept = placeAside(file, when)
    // This version cannot tell which copy has the newer one whole: it is the copy made just before.
    const copy = isNewer ? made : await copyWith(folder, file)
    const one: Aside = { file, kept, isNewer, isBack: false, copy, isSeen: false }
    const others = now.aside.filter((other) => other.file !== file)
    // Written down before it moves: a stop in between must not lose it without a word.
    now = { ...now, aside: [...others, one] }
    await saveSafeState(folder, now)
    const original = isNewer ? null : await wholeOriginal(folder, file)
    if (original !== null) {
      await putAside(folder, file, kept, copyWhole)
      await replaceWith(original, mine)
    } else if (!accounts.includes(file)) {
      // The window needs to see that its choices are damaged: it then knows what was forgotten.
      await putAside(folder, file, kept, file === CHOICES_FILE ? copyWhole : undefined)
    } else if (await bringAccountsBack(folder, file, kept, copy)) {
      now = { ...now, aside: [...others, { ...one, isBack: true }] }
      await saveSafeState(folder, now)
    }
  }
  return now
}

/** What an older version could not read and put aside, once a version that can is here again. When the
 *  older one wrote another in its place, the person chooses between the two. */
async function bringNewerBack(folder: string, state: SafeState, when: Date): Promise<SafeState> {
  let now = state
  for (const one of state.aside.filter(({ isNewer, isBack }) => isNewer && !isBack)) {
    const kept = at(path.join(folder, SAFE_FOLDER), one.kept)
    if (!(await isThere(kept)) || !(await isFileWhole(path.basename(one.file), kept))) {
      continue
    }
    const others = now.aside.filter((other) => other !== one)
    if (await isThere(at(folder, one.file))) {
      const chosen: Aside = { ...one, isNewer: false, isSeen: false }
      now = { ...now, aside: [...others, chosen] }
    } else {
      if (isBuild(one.file) && one.copy !== null) {
        const apart = now.aside.map((other) => other.file)
        await bringWhatIsOfTheBuild(folder, { build: one.file, copy: one.copy }, apart, when)
      }
      await takeBack(folder, one.file, kept)
      now = { ...now, aside: others }
    }
    await saveSafeState(folder, now)
  }
  return now
}

/** The copies the app still offers to go back to. */
const offered = ({ aside }: SafeState): ReadonlySet<string> =>
  new Set(
    aside.flatMap(({ copy, isBack, isNewer, isSeen }) =>
      copy && !isBack && (isNewer || !isSeen) ? [copy] : []
    )
  )

const hasNothing = async (folder: string): Promise<boolean> => {
  const files = Object.keys(PART_OF).map((file) => isThere(at(folder, file)))
  return (await Promise.all(files)).every((is) => !is) && (await accountsFiles(folder)).length === 0
}

/** Runs before anything reads or changes what the person saved. False when the app must close. */
export async function openSavedData(options: SavedDataOptions): Promise<boolean> {
  const { folder, version, ask, now = () => new Date() } = options
  let state = FIRST
  let isNewer = false
  let isAsked = false
  let isCopied = false
  let made: string | null = null
  for (;;) {
    try {
      // Another try goes on from what the disk says, not from what the last one had in hand.
      state = await readSafeState(folder)
      if (!isAsked) {
        isNewer = state.version !== null && isOlderThan(version, state.version)
        if (isNewer && (await ask('newer-data', state.version)) === 'close') {
          return false
        }
        isAsked = true
      }
      await dropHalves(folder)
      state = await goBack(folder, state, now())
      if (!isCopied && state.version !== version && !(await hasNothing(folder))) {
        made = await makeCopy(folder, state.version, now())
        await dropOldCopies(folder, new Set([...offered(state), ...(made ? [made] : [])]), [
          ...Object.keys(PART_OF),
          ...(await otherBuildsFiles(folder)),
          ...(await accountsFiles(folder))
        ])
      }
      isCopied = true
      state = await bringNewerBack(folder, state, now())
      state = await setBadAside(folder, state, isNewer, made, now())
      if (state.version !== version) {
        state = { ...state, version }
        await saveSafeState(folder, state)
      }
      return true
    } catch (error) {
      console.error('[poe2] the saved data was not made ready', error)
      const worry = isDiskFull(error) ? 'no-room' : isCopied || !isAsked ? 'held' : 'not-copied'
      const decision = await ask(worry, null)
      if (decision === 'close') {
        return false
      }
      if (decision === 'open') {
        if (isCopied || !isAsked) {
          return true
        }
        // Without a copy, what does not open is still not written over.
        isCopied = true
      }
    }
  }
}
