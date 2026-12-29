import type { PictureKey, PictureKind } from '../../../shared/poe2/game-pictures'
import { pictureAddress } from './picture-address'

type Listed = Record<PictureKind | 'uniqueBase', Readonly<Record<string, string>>>

// Without types to check: it is big and written by config/scripts/poe2/generate-game-pictures.mjs.
const DATA = import.meta.glob<{ default: unknown }>('./data/pictures.json')

let listed: Promise<Listed> | null = null

/** Read when the first picture is asked for, and never before. */
async function readListed(): Promise<Listed> {
  listed ??= DATA['./data/pictures.json']!().then((file) => file.default as Listed)
  try {
    return await listed
  } catch (error) {
    listed = null
    throw error
  }
}

export async function addressOf(key: PictureKey): Promise<string | null> {
  const at = key.indexOf(':')
  const names = (await readListed())[key.slice(0, at) as PictureKind]
  const name = key.slice(at + 1)
  return Object.hasOwn(names, name) ? pictureAddress(names[name]!) : null
}

/** What a unique without a picture shows: the one of its base. */
export async function insteadOf(key: PictureKey): Promise<PictureKey | null> {
  const name = key.slice(key.indexOf(':') + 1)
  const { uniqueBase } = await readListed()
  return key.startsWith('unique:') && Object.hasOwn(uniqueBase, name)
    ? `base:${uniqueBase[name]!}`
    : null
}
