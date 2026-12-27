import { hasArt, pieceOf, placeOf, type ArtPiece } from './art-files'
import { lineLook, type ArtState, type LineLook } from './line-look'

export type { ArtPiece, ArtState, LineLook }
export { gameArtVersion, onGameArt } from './art-files'

export type FrameOf = 'small' | 'notable' | 'keystone' | 'jewel' | 'ascendancy-start'

/** Everything of the game a screen can ask to draw. The files and where they came from: NOTICE. */
export type ArtRequest =
  /** A point's icon, as the tree's data writes it: `passives/chaosdamagenode`. */
  | { kind: 'icon'; name: string }
  /** `own`: the special frame of an ascendancy or a rare point. */
  | { kind: 'frame'; of: FrameOf; state: ArtState; own?: string }
  /** A jewel by the name of its unique or of its base. */
  | { kind: 'jewel'; name: string }
  /** `ring`, `ring-lit`, a class or ascendancy, or the pattern behind a group of points. */
  | { kind: 'background'; name: string }
  /** What stands for one of the Atlas trees. */
  | { kind: 'emblem'; name: string }

const FRAMES: Record<FrameOf, Record<ArtState, string>> = {
  small: {
    off: 'psskillframe',
    later: 'psskillframe',
    next: 'psskillframehighlighted',
    on: 'psskillframeactive'
  },
  notable: frames('notableframe'),
  keystone: frames('keystoneframe'),
  jewel: frames('jewelframe'),
  'ascendancy-start': {
    off: 'ascendancymiddle',
    later: 'ascendancymiddle',
    next: 'ascendancymiddle',
    on: 'ascendancymiddle'
  }
}
const OWN_ENDS: Record<ArtState, readonly string[]> = {
  off: [],
  later: [],
  next: ['canallocate'],
  on: ['allocated', 'active']
}
const BACKGROUNDS: Record<string, string | undefined> = {
  ring: 'bgtree',
  'ring-lit': 'bgtreeactive'
}

function frames(name: string): Record<ArtState, string> {
  const [off, next, on] = ['unallocated', 'canallocate', 'allocated'].map((end) => name + end)
  return { off: off!, later: off!, next: next!, on: on! }
}

/** The data's own names, as config/scripts/poe2/generate-game-art.py shortens them. */
export const artKey = (name: string): string =>
  name
    .toLowerCase()
    .replace(/\.dds$/, '')
    .replace(/^art\/2dart\/skillicons\//, '')

function keyOf(request: ArtRequest): string | null {
  switch (request.kind) {
    case 'icon':
      return artKey(request.name)
    case 'jewel':
      return request.name.toLowerCase()
    case 'emblem':
      return `emblem/${request.name}`
    case 'background': {
      const name = request.name.toLowerCase()
      return BACKGROUNDS[name] ?? [name, `classes${name}`].find(hasArt) ?? null
    }
    case 'frame': {
      const { own, state } = request
      if (own) {
        const base = own.replace(/(normal|unallocated)$/, '')
        const other = OWN_ENDS[state].map((end) => base + end).find(hasArt)
        if (other ?? hasArt(own)) {
          return other ?? own
        }
      }
      return FRAMES[request.of][state]
    }
  }
}

/**
 * The one door to the game's drawings. A line answers how to stroke it; the others answer the image
 * and the place to cut, or null when there is no such drawing or it is still being read
 * (`onGameArt` tells when to ask again). It never answers another drawing in the place of one.
 */
export function gameArt(request: { kind: 'line'; state: ArtState; of?: 'ascendancy' }): LineLook
export function gameArt(request: ArtRequest, pixels: number): ArtPiece | null
export function gameArt(
  request: ArtRequest | { kind: 'line'; state: ArtState; of?: 'ascendancy' },
  pixels = Infinity
): LineLook | ArtPiece | null {
  if (request.kind === 'line') {
    return lineLook(request.state, request.of)
  }
  const key = keyOf(request)
  return key === null ? null : pieceOf(key, pixels)
}

/** Whether there is such a drawing at all, read or not. */
export function hasGameArt(request: ArtRequest): boolean {
  const key = keyOf(request)
  return key !== null && hasArt(key)
}

/** For elements of the page, which cut the drawing with a background. */
export function gameArtPlace(request: ArtRequest): ReturnType<typeof placeOf> {
  const key = keyOf(request)
  return key === null ? null : placeOf(key)
}
