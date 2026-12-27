import { create } from 'zustand'
import type { BuildSelection, Poe2KeptBuild } from '../../../../shared/poe2/build'

const NONE: readonly never[] = []

type KeptBuilds = {
  /** The one on the screens first, then the ones used last. */
  readonly kept: readonly Poe2KeptBuild[]
  /** The names of all but the one on the screens: what is theirs is never taken for this one's. */
  readonly others: readonly string[]
}

/** The person's builds, as the app's main process keeps them. */
export const useKeptBuilds = create<KeptBuilds>(() => ({ kept: NONE, others: NONE }))

const namesBut = (kept: readonly Poe2KeptBuild[], id: string | undefined): readonly string[] =>
  kept.filter((one) => one.id !== id).flatMap(({ owner }) => owner.exact)

export function tellKept(kept: readonly Poe2KeptBuild[]): void {
  const current = kept.find((one) => one.current)
  useKeptBuilds.setState({ kept, others: namesBut(kept, current?.id) })
}

export async function loadKeptBuilds(): Promise<void> {
  try {
    tellKept(await window.api.poe2Build.listKept())
  } catch (error) {
    console.error('[poe2] the kept builds were not listed', error)
  }
}

export const watchKeptBuilds = (): (() => void) => window.api.poe2Build.onKeptChanged(tellKept)

/** The moment the build came, which is how the build on the screens is told from the others. */
export function momentOf({ owner }: Poe2KeptBuild): string {
  const name = owner.exact.find((one) => one.includes('|at ')) ?? ''
  return name.slice(name.lastIndexOf('|at ') + 4)
}

/** The stage the person left the build of this moment at. */
export const keptStage = (importedAt: string): BuildSelection | null =>
  useKeptBuilds.getState().kept.find((one) => momentOf(one) === importedAt)?.stage ?? null

/** Whose what is tied to a name is: `idOf` says where a build would find its own. */
export function keptOwnerOf(
  kept: readonly Poe2KeptBuild[],
  place: string,
  idOf: (owner: Poe2KeptBuild['owner'], others: readonly string[]) => string
): Poe2KeptBuild | null {
  return kept.find((one) => idOf(one.owner, namesBut(kept, one.id)) === place) ?? null
}
