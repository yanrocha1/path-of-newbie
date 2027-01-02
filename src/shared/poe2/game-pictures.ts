// poe2: the game's own pictures, each fetched only once it shows and kept on this PC. The screen names
// a picture; only main knows where it is. `gamePictures` in app-identity.json turns all of it off.

export const PICTURE_KINDS = ['gem', 'base', 'unique', 'stack', 'wiki'] as const
export type PictureKind = (typeof PICTURE_KINDS)[number]
/** By the English name: `gem:Fireball`, `base:Sapphire Ring`, `unique:Alpha's Howl`,
 *  `stack:Orb of Alchemy`. `wiki:Some_file.png` is a file of the PoE2 Wiki, for the guides. */
export type PictureKey = `${PictureKind}:${string}`

/** How long a screen waits before it asks by itself for a picture that did not come: a few times,
 *  each later than the last. Main still has the last word on asking the site. */
export const PICTURE_AGAIN_MS: readonly number[] = [3, 6, 12, 24].map((minutes) => minutes * 60_000)

/** Ends the address of a picture that is a square with no transparent edge, and not a stone. */
export const SKILL_DRAWING = '#skill'

const LONGEST_KEY = 120

const isPictureKey = (raw: unknown): raw is PictureKey =>
  typeof raw === 'string' &&
  raw.length <= LONGEST_KEY &&
  PICTURE_KINDS.some((kind) => raw.startsWith(`${kind}:`))

export const pictureKeyOrNull = (raw: unknown): PictureKey | null =>
  isPictureKey(raw) ? raw : null

export function readPictureKey(raw: unknown): PictureKey {
  if (isPictureKey(raw)) {
    return raw
  }
  throw new Error('Blocked by Path of Newbie: unknown picture')
}

export const POE2_PICTURES_CHANNELS = {
  isOn: 'poe2-pictures:is-on',
  setOn: 'poe2-pictures:set-on',
  get: 'poe2-pictures:get',
  changed: 'poe2-pictures:changed'
} as const

/** What any of our windows may do. */
export type PicturesDoor = {
  /** As a `data:` address, or null: there is none, it did not come, or the person wants none. */
  get: (key: PictureKey) => Promise<string | null>
  onChanged: (callback: (on: boolean) => void) => () => void
}

export type Poe2PicturesApi = PicturesDoor & {
  isOn: () => Promise<boolean>
  setOn: (on: boolean) => Promise<void>
}
