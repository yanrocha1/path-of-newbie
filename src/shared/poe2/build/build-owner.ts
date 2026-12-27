import { summaryKey } from './build-summary'
import type { Poe2Build } from './build-types'

/** Which build it is: whose Atlas, whose conversation, and which of the kept ones. */
export type BuildOwner = {
  /** Class, ascendancy and file name: two characters can share it. */
  readonly key: string
  /** The same character before the first ascendancy; null when there is none yet. */
  readonly before: string | null
  /** This very build, each enough by itself: when it came, its link, and what is in it. */
  readonly exact: readonly string[]
  /** For the person to tell one from another. */
  readonly label: string
  readonly level: number
  /** It has a file's name: with the class and the ascendancy, enough to go on without asking. */
  readonly isNamed: boolean
}

type Owned = Pick<Poe2Build, 'character' | 'source' | 'sets' | 'notes'>
const LABEL_LENGTH = 90
const read = new WeakMap<Owned, BuildOwner>()

/** Whether a kept name is one of this key's: the key itself, as older versions kept, or an exact one. */
export const isOfKey = (name: string, key: string): boolean =>
  name === key || name.startsWith(`${key}|`)

/** Whether a kept name is of this class and ascendancy, whatever the file is called. */
export const isAlike = (name: string, key: string): boolean =>
  name.startsWith(`${JSON.stringify(JSON.parse(key).slice(0, 2)).slice(0, -1)},`)

/** Level, items, points and the day change in the same character, so alike is not yet the same. */
export function buildOwner(build: Owned): BuildOwner {
  const known = read.get(build)
  if (known) {
    return known
  }
  const { character, source, sets, notes } = build
  const { className, ascendancy, level } = character
  const later = ascendancy === 'None' ? '' : ascendancy
  const file =
    'fileName' in source
      ? source.fileName
          .replace(/\.(?:xml|build)$/i, '')
          // The browser's mark on a second download.
          .replace(/\s*\(\d+\)$/, '')
          .trim()
      : ''
  const keyWith = (ascended: string): string =>
    JSON.stringify([className, ascended, file].map((part) => part.toLowerCase()))
  const key = keyWith(later)
  const owner = {
    key,
    before: later ? keyWith('') : null,
    exact: [
      `at ${source.importedAt}`,
      ...(source.kind === 'link' ? [`link ${source.url}`] : []),
      `same ${summaryKey(JSON.stringify([character, sets, notes]))}`
    ].map((mark) => `${key}|${mark}`),
    label: [className, later, file].filter(Boolean).join(' · ').slice(0, LABEL_LENGTH),
    level,
    isNamed: file !== ''
  }
  read.set(build, owner)
  return owner
}

/** Only the moment it came, which no other import shares. */
const isMoment = (name: string): boolean => name.includes('|at ')
export const lastingNames = ({ exact }: BuildOwner): readonly string[] =>
  exact.filter((name) => !isMoment(name))

export type KnownBuild = {
  readonly id: string
  readonly owner: BuildOwner
  /** What it was known by when it was brought: a swap changes what is in it. */
  readonly names: readonly string[]
}

/** The kept build that this one, just brought, is a newer version of. Null when there is none, or when
 *  only the person could say: then it stays beside the others. */
export function sameBuildOf(owner: BuildOwner, kept: readonly KnownBuild[]): string | null {
  const names = new Set(lastingNames(owner))
  const exact = kept.find((one) =>
    [...one.names, ...lastingNames(one.owner)].some((name) => names.has(name))
  )
  if (exact) {
    return exact.id
  }
  const [only, ...others] = kept.filter((one) => one.owner.key === owner.key)
  return only && others.length === 0 && owner.isNamed && only.owner.level <= owner.level
    ? only.id
    : null
}
