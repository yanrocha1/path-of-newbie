import type { Poe2Build, Poe2KeptBuild } from '../../../shared/poe2/build'
import { cardOf, keptBuilds } from './kept-cards'
import { NEW_ENTRY, type KeptEntry } from './kept-list'

export type PretendKept = {
  readonly id: string
  readonly build: Poe2Build
  readonly entry?: Partial<KeptEntry>
}

/** Several builds as the store lists them, without a disk. */
export const pretendKept = (
  all: readonly PretendKept[],
  current: string | null = all[0]?.id ?? null
): readonly Poe2KeptBuild[] =>
  keptBuilds(
    all.map(({ id, build, entry }) => ({
      ...cardOf(build),
      id,
      entry: { ...NEW_ENTRY, ...entry }
    })),
    current
  )

/** What reads the builds, of a store with only the one on the screens. */
export const storeOf = (current: () => Poe2Build | null) => ({
  getCurrent: async () => current(),
  getSaved: async () => {
    const build = current()
    return build && { build, xml: '' }
  },
  listKept: async () => {
    const build = current()
    return build ? pretendKept([{ id: 'first', build }]) : []
  },
  openKept: async () => null,
  subscribeKept: () => {},
  subscribeUsed: () => {}
})
