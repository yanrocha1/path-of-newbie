import { create } from 'zustand'
import type {
  JoinRequest,
  Poe2Build,
  Poe2BuildErrorCode,
  Poe2BuildImportResult
} from '../../../../shared/poe2/build'
import { isStage, sameStage } from './same-stage'
import { tellBrought } from './just-brought'
import { takeFiles } from './several-files'
import {
  savedSelection,
  withItemSet,
  type BuildSelection
} from '../../../../shared/poe2/build/build-view'
import { summariseBuild, type SummarisedBuild } from '../../../../shared/poe2/build/build-summary'
import { keptStage } from './kept-builds'
import {
  keepBuildSummary,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'

type CurrentBuild = {
  build: Poe2Build | null
  /** What the AI is told of it, and the pieces it may point at. */
  told: SummarisedBuild | null
  selection: BuildSelection | null
  /** False until the saved build was looked for. */
  loaded: boolean
  reading: boolean
  error: Poe2BuildErrorCode | null
}

const NO_BUILD = { build: null, told: null, selection: null }

/** The imported build, as the app's main process keeps it. */
export const useBuild = create<CurrentBuild>(() => ({
  ...NO_BUILD,
  loaded: false,
  reading: false,
  error: null
}))

/** Which build it is, as it is now. The key alone may be the same for two that differ only in their
 *  points. */
export const buildMark = ({ build, told }: Pick<CurrentBuild, 'build' | 'told'>): string | null =>
  told && `${build?.source?.importedAt ?? ''} ${told.key}`

function hold(
  build: Poe2Build | null,
  look: (build: Poe2Build) => BuildSelection = startSelection
): SummarisedBuild | null {
  const told = build && summariseBuild(build)
  keepBuildSummary(told?.summary ?? null)
  useBuild.setState(
    build ? { build, told, selection: look(build), loaded: true } : { ...NO_BUILD, loaded: true }
  )
  void keepStage()
  return told
}

/** Where the person left this build, while its file still has that stage. */
function startSelection(build: Poe2Build): BuildSelection {
  const stage = keptStage(build.source.importedAt)
  const { sets } = build
  return stage &&
    sets.items.some(({ id }) => id === stage.itemSetId) &&
    sets.skills.some(({ id }) => id === stage.skillSetId) &&
    sets.trees[stage.treeIndex - 1]
    ? // An older version kept which weapons were being looked at here, and only those in hand have numbers.
      withItemSet(build, stage, stage.itemSetId)
    : savedSelection(build)
}

/** Each build goes on at its own stage when the person comes back to it. */
async function keepStage(): Promise<void> {
  const { build, selection } = useBuild.getState()
  if (!build || !selection) {
    return
  }
  const { importedAt } = build.source
  const stage = isStage(selection, savedSelection(build)) ? null : selection
  const before = keptStage(importedAt)
  if (stage === before || (stage && before && isStage(stage, before))) {
    return
  }
  try {
    await window.api.poe2Build.keepStage(importedAt, stage)
  } catch (error) {
    console.error('[poe2] the stage of the build was not kept', error)
  }
}

function applyBuild(build: Poe2Build | null): SummarisedBuild | null {
  const old = useBuild.getState()
  const isHere = old.build !== null && old.build.source.importedAt === build?.source.importedAt
  const told = hold(build, (next) =>
    !isHere
      ? startSelection(next)
      : // A swap is on the stage the file is saved with.
        summariseBuild(next).key === old.told?.key && old.selection
        ? old.selection
        : savedSelection(next)
  )
  const { character, build: buildKey } = usePoe2Preferences.getState()
  if (!told && character === 'build') {
    updatePreferences({ character: 'none', build: '' })
  } else if (told && character === 'build' && buildKey !== told.key) {
    switchToImportedBuild()
  }
  return told
}

/** Shows the imported build instead of the example; the conversation follows the build. */
export function switchToImportedBuild(): void {
  const { told } = useBuild.getState()
  if (told) {
    forgetImportError()
    updatePreferences({ character: 'build', build: told.key })
  }
}

/** Changes being saved: what the main process tells of the build waits for the last of them. */
let changing = 0
/** The main process told of a build while another one was being brought. */
let isLate = false

/** Runs a change of the build and shows the build it left. */
export async function changingBuild<T>(change: () => Promise<T>): Promise<T> {
  changing += 1
  try {
    return await change()
  } finally {
    changing -= 1
    if (changing === 0) {
      applyBuild(await window.api.poe2Build.getCurrent())
    }
  }
}

/** The same character, saved again in its own file: the stage being looked at stays. */
function applySavedAgain(build: Poe2Build): void {
  const { build: old, selection } = useBuild.getState()
  const told = hold(
    build,
    (next) => (old && selection && sameStage(old, selection, next)) || savedSelection(next)
  )
  if (told && usePoe2Preferences.getState().character === 'build') {
    updatePreferences({ build: told.key })
  }
}

/** Runs what puts the followed file's build in the place of this one. */
export async function goingOnWith(take: () => Promise<boolean>): Promise<boolean> {
  changing += 1
  let taken = false
  try {
    taken = await take()
    return taken
  } finally {
    changing -= 1
    const old = useBuild.getState().build
    const build = await window.api.poe2Build.getCurrent()
    // Another one may have been imported at that very moment.
    if (taken && build && build.source.importedAt === old?.source.importedAt) {
      applySavedAgain(build)
    } else if (changing === 0) {
      // Otherwise a swap accepted at that moment shows it.
      applyBuild(build)
    }
  }
}

/** Reads the build saved by an earlier run. Works offline. */
export async function loadBuild(): Promise<void> {
  try {
    applyBuild(await window.api.poe2Build.getCurrent())
  } catch (error) {
    console.error('[poe2] the saved build was not read', error)
    useBuild.setState({ loaded: true })
  }
}

/** Keeps the screens and preferences aligned when the main process clears or changes the build. */
export function watchBuildChanges(): () => void {
  return window.api.poe2Build.onChanged((build) => {
    if (useBuild.getState().reading) {
      isLate = true
    } else if (changing === 0) {
      applyBuild(build)
    }
  })
}

/**
 * A code never has a dot before a slash, and every link does. A link we do not accept still counts
 * as one, so the person reads that instead of "invalid code".
 */
export function linkIn(text: string): string | null {
  const match = /^(?:https?:\/\/(\S+)|((?:[\w-]+\.)+[a-z]{2,}(?::\d+)?\/\S+))$/i.exec(text.trim())
  return match ? `https://${match[1] ?? match[2]}` : null
}

/** A failure belongs to the attempt that had it, not to the next time the field is opened. */
export function forgetImportError(): void {
  useBuild.setState({ error: null })
}

/** Reads what was pasted or, without it, asks for a file. */
export function importBuild(pasted?: string): Promise<boolean> {
  const api = window.api.poe2Build
  if (pasted === undefined) {
    return bring(async () => {
      const result = await api.importFile()
      if ('files' in result) {
        takeFiles(result.files)
        return { ok: false, cancelled: true }
      }
      return result
    })
  }
  const link = linkIn(pasted)
  return bring(() => (link ? api.importLink(link) : api.importCode(pasted)))
}

/** What a dropped file may weigh before it is read; the main process checks again. */
const MAX_DROPPED_BYTES = 2 * 1024 * 1024

/** Reads a file the person dropped on the window. Only its name and text leave the screen. */
export function importDroppedBuild(file: File): Promise<boolean> {
  return bring(async () => {
    if (!/\.(?:build|xml)$/i.test(file.name)) {
      return { ok: false, error: { code: 'bad-file' } }
    }
    if (file.size > MAX_DROPPED_BYTES) {
      return { ok: false, error: { code: 'too-large' } }
    }
    // A folder can have any name, and has no text.
    const text = await file.text().catch(() => null)
    return text === null
      ? { ok: false, error: { code: 'bad-file' } }
      : window.api.poe2Build.importDropped(file.name, text)
  })
}

/** Reads a build found on this PC, by the id its list gave. */
export function importFoundBuild(id: string): Promise<boolean> {
  return bring(() => window.api.poe2Build.importFound(id))
}

/** Reads a build that a site's export button gave, by the id its list gave. */
export function importBroughtBuild(id: string, beside = false): Promise<boolean> {
  return bring(() => window.api.poe2Build.importBrought(id, beside))
}

/** Makes one build of the phases of a guide. A number is of accepted swaps it would lose: the person
 *  says first. */
export async function joinPartsOfGuide(request: JoinRequest): Promise<boolean | number> {
  let swaps = 0
  const isDone = await bring(async () => {
    const result = await window.api.poe2Build.joinParts(request)
    if ('swaps' in result) {
      swaps = result.swaps
      return { ok: false, cancelled: true }
    }
    return result
  })
  return isDone || swaps || false
}

/** Puts one of the kept builds on every screen, with its own stage, Atlas and conversation. */
export const switchToBuild = (id: string): Promise<boolean> =>
  bring(() => window.api.poe2Build.useKept(id), true)

/** Puts one of its paths on every screen; the stage and what the person marked stay. `full`: the build
 *  has no room for one more, and nothing changed. */
export async function switchToPath(
  build: string,
  path: string
): Promise<'done' | 'failed' | 'full'> {
  let isFull = false
  const isDone = await bring(async () => {
    const answer = await window.api.poe2Path.use(build, path)
    if ('full' in answer) {
      isFull = true
      return { ok: false, cancelled: true }
    }
    return answer
  }, true)
  return isDone ? 'done' : isFull ? 'full' : 'failed'
}

/** A failure keeps the build that was there. */
async function bring(read: () => Promise<Poe2BuildImportResult>, isKept = false): Promise<boolean> {
  if (useBuild.getState().reading) {
    return false
  }
  isLate = false
  useBuild.setState({ reading: true, error: null })
  try {
    const result = await read()
    if (result.ok) {
      isLate = false
      const { build: old, selection } = useBuild.getState()
      const isNewer = old?.source.importedAt === result.build.source.importedAt
      hold(
        result.build,
        (next) => (isNewer && selection && sameStage(old, selection, next)) || startSelection(next)
      )
      switchToImportedBuild()
      if (!isKept) {
        tellBrought()
      }
      return true
    }
    if ('error' in result) {
      useBuild.setState({ error: result.error.code })
    }
  } catch (error) {
    console.error('[poe2] the build was not imported', error)
    useBuild.setState({ error: 'invalid-code' })
  } finally {
    useBuild.setState({ reading: false })
    if (isLate) {
      isLate = false
      await loadBuild()
    }
  }
  return false
}

export function chooseSets(patch: Partial<BuildSelection>): void {
  const { selection } = useBuild.getState()
  if (selection) {
    useBuild.setState({ selection: { ...selection, ...patch } })
    void keepStage()
  }
}

/** Back to the sets the conversation talks about. */
export function showSavedSets(): void {
  const { build } = useBuild.getState()
  if (build) {
    useBuild.setState({ selection: savedSelection(build) })
    void keepStage()
  }
}
