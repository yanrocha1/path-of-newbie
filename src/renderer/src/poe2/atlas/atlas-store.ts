import { create } from 'zustand'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { atlasOwner, isOfKey, type AtlasOwner } from './atlas-owner'
import { textsNumbered, textsOfFile } from './atlas-kept-texts'
import { keepPoints, NO_POINTS, readPoints, type KeptPoints } from './atlas-points'
import { forgotten, withoutAnswers } from './atlas-forgotten'
import { NO_PROFILE } from './atlas-saved'
import {
  emptyId,
  isAtlasInDoubt,
  isUsedAtlas,
  own,
  resolveAtlas,
  withoutEmpty,
  type KeptAtlas
} from './atlas-whose'

type AtlasStore = KeptPoints & {
  /** False when this PC refused to keep the latest change. */
  readonly saved: boolean
  /** An earlier file was damaged, and is kept beside this one. */
  readonly hasDamaged: boolean
}

const EMPTY: KeptAtlas = { label: '', trees: {}, answers: { profile: NO_PROFILE, goals: [] } }

/** Empty until the file is read, and nothing changes before that: see `pointsRead`. */
export const useAtlasStore = create<AtlasStore>(() => ({
  ...NO_POINTS,
  saved: true,
  hasDamaged: false
}))

/** Says again the texts that were kept only as numbers, once the file is read. */
function withFileTexts(atlases: AtlasStore['atlases']): AtlasStore['atlases'] {
  const { atlas: file } = useAtlasData.getState()
  return file ? textsOfFile(atlases, file) : atlases
}

export function currentOwner(): AtlasOwner | null {
  const { build } = useBuild.getState()
  return build && atlasOwner(build)
}

const otherNames = (): readonly string[] => useKeptBuilds.getState().others
export const useOtherNames = (): readonly string[] => useKeptBuilds(({ others }) => others)

export function currentAtlasId(): string {
  return resolveAtlas(useAtlasStore.getState(), currentOwner(), otherNames()).id
}

export function currentAtlas(): KeptAtlas {
  return own(useAtlasStore.getState().atlases, currentAtlasId()) ?? EMPTY
}

export function useAtlasId(): string {
  const build = useBuild((state) => state.build)
  const others = useOtherNames()
  return useAtlasStore((state) => resolveAtlas(state, build && atlasOwner(build), others).id)
}

export function useCurrentAtlas(): KeptAtlas {
  const id = useAtlasId()
  return useAtlasStore((state) => own(state.atlases, id) ?? EMPTY)
}

/** With spoilers off, no hidden text is written: only its number. */
function written({ atlases, of, guessed, untold, lossSeen, apart }: AtlasStore): string {
  const { spoilers } = usePoe2Preferences.getState()
  const kept = spoilers ? atlases : textsNumbered(atlases)
  return JSON.stringify({ atlases: kept, of, guessed, untold, lossSeen, apart })
}

/** True once the latest change is on the disk. */
export const atlasOnDisk = (): Promise<boolean> => keeping

const TRY_AGAIN_MS = 5000
let keeping: Promise<boolean> = Promise.resolve(true)
let asked = 0

/** Writes what is on the screen now; when it fails, again now and then until it is on the disk. */
function keepNow(forgetting = false): void {
  asked += 1
  const mine = asked
  // Main remembers a forgetting that failed, for the next try.
  keeping = keepPoints(written(useAtlasStore.getState()), forgetting).then((saved) => {
    if (mine === asked) {
      if (saved !== useAtlasStore.getState().saved) {
        useAtlasStore.setState({ saved })
      }
      if (!saved) {
        setTimeout(() => mine === asked && keepNow(), TRY_AGAIN_MS)
      }
    }
    return saved
  })
}

function save(change: Partial<KeptPoints>, forgetting = false): void {
  // Over a file nobody read yet it would erase what is there.
  if (useAtlasData.getState().pointsRead) {
    useAtlasStore.setState({ untold: false, ...change })
    keepNow(forgetting)
  }
}

/** What is on this PC follows the spoilers, also when an older version or another choice wrote it. */
function keepWithinSpoilers(): void {
  const { atlases, untold } = useAtlasStore.getState()
  if (Object.keys(atlases).length > 0) {
    save({ untold })
  }
}

usePoe2Preferences.subscribe((now, before) => {
  if (now.spoilers !== before.spoilers) {
    keepWithinSpoilers()
  }
})
useAtlasData.subscribe((now, before) => {
  if (now.atlas && now.atlas !== before.atlas) {
    useAtlasStore.setState(({ atlases }) => ({ atlases: withFileTexts(atlases) }))
    keepWithinSpoilers()
  }
})

/** False when the window is opening anew, to read them then. */
async function takePoints(tries: number): Promise<boolean> {
  const read = await readPoints(tries)
  if (!read) {
    return false
  }
  const { points, areOld, hasDamaged } = read
  useAtlasStore.setState({
    ...points,
    atlases: withFileTexts(points.atlases),
    saved: true,
    hasDamaged
  })
  useAtlasData.setState({ pointsRead: true })
  if (areOld) {
    keepNow()
  } else if (useAtlasData.getState().atlas) {
    keepWithinSpoilers()
  }
  await keeping
  return true
}

const WAITS_MS = [100, 400, 1000]

async function untilRead(): Promise<boolean> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await takePoints(tries)
    } catch (error) {
      if (tries === 0) {
        console.error('[poe2] the points of the Atlas are there and did not open', error)
      }
      await pause(WAITS_MS[tries] ?? TRY_AGAIN_MS)
    }
  }
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

let reading: Promise<boolean> | undefined

/** The points as they were left, once per opening of the window. Call it after the choices were read:
 *  what is written follows the spoilers. */
export function loadAtlasPoints(): Promise<boolean> {
  reading ??= untilRead()
  return reading
}

const namesOf = ({ exact }: AtlasOwner, id: string): Record<string, string> =>
  Object.fromEntries(exact.map((name) => [name, id]))

/** Ties the build on the screen to its Atlas. A guess is kept as one, so the person can undo it. */
function keepFor(
  owner: AtlasOwner | null,
  id: string,
  atlas: KeptAtlas,
  more: Partial<KeptPoints> = {}
): void {
  if (isAtlasInDoubt(id)) {
    return
  }
  const store = useAtlasStore.getState()
  if (!owner) {
    save({ atlases: { ...store.atlases, [id]: atlas }, ...more })
    return
  }
  const { level = owner.level } = atlas
  const kept = { ...atlas, level: Math.max(level, owner.level) }
  const [name] = owner.exact
  const isGuess = name !== undefined && resolveAtlas(store, owner, otherNames()).isGuess === true
  const tied = {
    atlases: { ...store.atlases, [id]: atlas.label ? kept : { ...kept, label: newLabel(owner) } },
    of: { ...store.of, ...namesOf(owner, id) },
    guessed: isGuess ? { ...store.guessed, [name]: level } : store.guessed
  }
  save({ ...withoutEmpty(tied, id), ...more })
}

type Tied = Pick<AtlasStore, 'atlases' | 'of' | 'guessed'>

/** With the build on the screen tied to `id`. */
export const saveTied = (id: string, tied: Tied): void => save(withoutEmpty(tied, id))

/** Numbered when another one is called the same. */
export function newLabel({ label }: AtlasOwner): string {
  const { atlases } = useAtlasStore.getState()
  const isTaken = (name: string): boolean =>
    Object.values(atlases).some((atlas) => atlas.label === name)
  let name = label
  for (let count = 2; isTaken(name); count += 1) {
    name = `${label} (${count})`
  }
  return name
}

/** Changes only the Atlas of the build on the screen. */
export function changeKept(change: (atlas: KeptAtlas) => KeptAtlas): void {
  const changed = { ...change(currentAtlas()), at: new Date().toISOString() }
  keepFor(currentOwner(), currentAtlasId(), changed)
}

/** What the game marked by itself: it is not the person coming back after "forget me". */
export function changeByGame(trees: KeptAtlas['trees']): void {
  const { untold } = useAtlasStore.getState()
  keepFor(currentOwner(), currentAtlasId(), { ...currentAtlas(), trees }, { untold })
}

/** Ties the build to the Atlas it opened with, so the next build does not take the same one. */
export function settleAtlas(): void {
  const owner = currentOwner()
  const { of } = useAtlasStore.getState()
  const id = currentAtlasId()
  if (owner?.exact.some((name) => own(of, name) !== id)) {
    keepFor(owner, id, currentAtlas())
  }
}

/** For the same character, saved again in its own file: whatever it became since, also another
 *  ascendancy, its Atlas goes on. Call it before the new build, and what it gives after. */
export function holdAtlas(): () => void {
  const isUsed = isUsedAtlas(currentAtlas())
  if (isUsed) {
    settleAtlas()
  }
  const id = currentAtlasId()
  return () => {
    if (isUsed && currentAtlasId() !== id) {
      chooseAtlas(id)
    }
  }
}

/** Without this build's guess, and the Atlas at the level it had before it. */
function withoutGuess(owner: AtlasOwner): Pick<AtlasStore, 'atlases' | 'guessed'> {
  const { atlases, of, guessed } = useAtlasStore.getState()
  const [name = ''] = owner.exact
  const before = own(guessed, name)
  const id = own(of, name) ?? ''
  const atlas = own(atlases, id)
  if (before === undefined || !atlas) {
    return { atlases, guessed }
  }
  const { [name]: _undone, ...others } = guessed
  const level = atlas.level === owner.level ? before : atlas.level
  return { atlases: { ...atlases, [id]: { ...atlas, level } }, guessed: others }
}

/** The person says which one this build uses. The others stay as they are. */
export function chooseAtlas(id: string): void {
  const { of } = useAtlasStore.getState()
  const owner = currentOwner()
  if (!owner) {
    return
  }
  const { atlases, guessed } = withoutGuess(owner)
  const chosen = own(atlases, id)
  if (chosen) {
    const { before, level } = owner
    // It got its ascendancy since: the label says so too.
    const isLater =
      before !== null &&
      Object.entries(of).every(([name, used]) => used !== id || isOfKey(name, before))
    const label = isLater ? newLabel(owner) : chosen.label
    saveTied(id, {
      atlases: { ...atlases, [id]: { ...chosen, label, level } },
      of: { ...of, ...namesOf(owner, id) },
      guessed
    })
  }
}

export const setPlayersApart = (apart: KeptPoints['apart']): void => save({ apart })

/** An empty one for this build: it is another character. */
export function startEmptyAtlas(): void {
  const { of } = useAtlasStore.getState()
  const owner = currentOwner()
  if (owner) {
    const { atlases, guessed } = withoutGuess(owner)
    const id = emptyId({ atlases, of }, owner, otherNames())
    const label = own(atlases, id)?.label || newLabel(owner)
    // An empty one it had already is only this build's now: the others were never said to be it.
    const others = Object.entries(of).filter(([, used]) => used !== id)
    saveTied(id, {
      atlases: { ...atlases, [id]: { ...EMPTY, label, level: owner.level, isApart: true } },
      of: { ...Object.fromEntries(others), ...namesOf(owner, id) },
      guessed
    })
  }
}

/** This build's own Atlas goes on, and the ones alike are not offered again. */
export function keepAtlasApart(): void {
  keepFor(currentOwner(), currentAtlasId(), { ...currentAtlas(), isApart: true })
}

export function useHasAtlasAnswers(): boolean {
  return useAtlasStore(({ atlases }) =>
    Object.values(atlases).some(
      (atlas) => JSON.stringify(forgotten(atlas)) !== JSON.stringify(atlas)
    )
  )
}

const PATIENCE_MS = 3000

/** For "forget me": of every build, the older copies too. False when this PC may still have some. */
export async function forgetAtlasAnswers(): Promise<boolean> {
  if (!useAtlasData.getState().pointsRead) {
    await Promise.race([loadAtlasPoints(), pause(PATIENCE_MS)])
    if (!useAtlasData.getState().pointsRead) {
      return false
    }
  }
  save(withoutAnswers(useAtlasStore.getState().atlases), true)
  return keeping
}

/** The person read that the file was damaged. */
export function noteLossSeen(): void {
  save({ untold: useAtlasStore.getState().untold, lossSeen: true })
}

export function tellAtlasAgain(): void {
  if (useAtlasStore.getState().untold) {
    save({ untold: false })
  }
}
