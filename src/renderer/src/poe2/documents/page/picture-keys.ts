import { isPlainWikiFile, type Picture } from '../../../../../shared/poe2/documents'
import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import type { KnownName } from './known-names'

export const keyOfKnown = ({ kind, name }: KnownName): PictureKey => `${kind}:${name}`

/** Whether it may show at all. One that may not is never asked for either. */
export const isPictureShown = (
  picture: Picture,
  of: { readonly spoilers: boolean; readonly known: (written: string) => KnownName | null }
): boolean =>
  of.spoilers ||
  (!picture.spoiler &&
    (picture.from !== 'wiki' || isPlainWikiFile(picture.name, (name) => of.known(name) !== null)))

/** The best first. The wiki has the drawing of a piece larger than the game's own site. */
export function keysOf(
  { from, name }: Picture,
  known: (written: string) => KnownName | null
): readonly PictureKey[] {
  if (from === 'wiki') {
    return [`wiki:${name}`]
  }
  if (from !== 'name') {
    return []
  }
  const found = known(name)
  if (!found) {
    return [`stack:${name}`]
  }
  const own = keyOfKnown(found)
  return found.kind === 'gem'
    ? [own]
    : [`wiki:${found.name.replaceAll(' ', '_')}_inventory_icon.png`, own]
}
