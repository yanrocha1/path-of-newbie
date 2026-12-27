import levels from '../../../../shared/poe2/build/gem-levels.json'
import looks from '../../../../shared/poe2/build/gem-looks.json'
import type { IconName } from '../shell/Icon'
import { imageNamed, type ImageName } from '../shell/item-images'
import type { AttributeId } from './more-numbers'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'

type About = Extract<
  IconName,
  | 'chaos'
  | 'fire'
  | 'cold'
  | 'lightning'
  | 'spirit'
  | 'find'
  | 'speed'
  | 'shield'
  | 'damage'
  | 'mana'
  | 'dexterity'
  | 'strength'
  | 'target'
  | 'sync'
  | 'new'
>
/** No attribute: a gem of a newer version, or one that has none. There is always a symbol. */
export type GemLook = { readonly attribute: AttributeId | null; readonly about: About }

const UNKNOWN: GemLook = { attribute: null, about: 'target' }

const LOOKS: ReadonlyMap<string, GemLook> = new Map(
  Object.entries(looks).flatMap(([attribute, kinds]) =>
    Object.entries(kinds).flatMap(([about, names]) =>
      names.map(
        (name: string) =>
          [
            name,
            {
              attribute: attribute === 'none' ? null : (attribute as AttributeId),
              about: about as About
            }
          ] as const
      )
    )
  )
)

/** The attribute that gives a gem its colour, and the icon of what it is about. */
export function gemLook(name: string): GemLook {
  return LOOKS.get(knownGem(name) ?? '') ?? UNKNOWN
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V']
const keyOf = (name: string): string =>
  name
    .replaceAll('’', "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ ([1-5])$/, (_, level: string) => ` ${NUMERALS[Number(level) - 1]}`)
    .toLowerCase()
const bare = (key: string): string => key.replace(/ [ivx]+$/, '')

const BY_KEY: ReadonlyMap<string, string> = new Map(
  [...LOOKS.keys()].map((name) => [keyOf(name), name])
)
/** For a level the lists do not have yet: the first one of the same name. */
const BY_BARE_KEY: ReadonlyMap<string, string> = new Map(
  [...LOOKS.keys()].toReversed().map((name) => [bare(keyOf(name)), name])
)

function knownGem(name: string): string | null {
  const key = keyOf(name)
  return LOOKS.has(name) ? name : (BY_KEY.get(key) ?? BY_BARE_KEY.get(bare(key)) ?? null)
}

const SAME_SUPPORT: ReadonlyMap<string, readonly string[]> = new Map(
  levels.flatMap((names) => names.map((name) => [name, names] as const))
)

/** The picture of this gem, or of the same support at another level: they differ in the number. */
export function gemImage(name: string): ImageName | null {
  const known = knownGem(name) ?? name
  for (const one of [known, ...(SAME_SUPPORT.get(known) ?? [])]) {
    const image = imageNamed(one)
    if (image) {
      return image
    }
  }
  return null
}

/** The game's own picture, for a gem that has none in the app. */
export const gemPicture = (name: string): PictureKey => `gem:${knownGem(name) ?? name}`
