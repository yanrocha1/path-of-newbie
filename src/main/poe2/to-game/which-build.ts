import type { Poe2Build, Poe2KeptBuild } from '../../../shared/poe2/build'
import type { Poe2BuildStore } from '../build/build-store'
import { readUsed, type UsedBuild } from '../use-build/used-file'
import { nameOf } from './planner-text'

/** What tells the build in use from every other one. */
export type WhichBuild = {
  /** Its own id among the kept ones: the same over swaps, paths and new stages. */
  readonly id: string | null
  /** With the versions it was made from, or that were made from it, by the AI and the person's yes. */
  readonly family: ReadonlySet<string>
  /** As the files 0.9.0 wrote say whose they are. */
  readonly owner: string
}

/** Two builds of one ascendancy are still two: a pasted code has only the moment it came to tell it by. */
const ownerOf = (build: Poe2Build): string => {
  const { character, source } = build
  const link = source.kind === 'link' ? source.url : source.kind === 'code' ? source.importedAt : ''
  return [character.className, character.ascendancy, nameOf(build), link].join('\n').toLowerCase()
}

export function familyOf(id: string, used: readonly UsedBuild[]): ReadonlySet<string> {
  const family = new Set([id])
  for (const one of family) {
    for (const { from, to, isNewer } of used) {
      if (isNewer && from !== null && (from === one || to === one)) {
        family.add(from).add(to)
      }
    }
  }
  return family
}

export type KeptIds = Pick<Poe2BuildStore, 'getUserDataDir'> & {
  readonly listKept: () => Promise<readonly Pick<Poe2KeptBuild, 'id' | 'current'>[]>
}

export async function whichBuild(store: KeptIds, build: Poe2Build): Promise<WhichBuild> {
  const id = (await store.listKept()).find(({ current }) => current)?.id ?? null
  // Without what tells them apart, a newer version is only one more build.
  const used = id === null ? [] : await readUsed(store.getUserDataDir()).catch(() => [])
  return { id, family: id === null ? new Set() : familyOf(id, used), owner: ownerOf(build) }
}
