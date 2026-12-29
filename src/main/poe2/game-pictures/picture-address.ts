export const PICTURE_ORIGIN = 'https://web.poecdn.com'
/** For what the game's own site has not: the PoE2 Wiki, and there only its folder of pictures. */
export const WIKI_PICTURES = 'https://www.poe2wiki.net/images/'

/** The folders are the first letters of a sum of the name. No other escape: one could hide a slash. */
const ON_WIKI = /^([0-9a-f])\/\1[0-9a-f]\/(?:[A-Za-z0-9_-]|%27|%2C|%28|%29)+$/
const OF_WIKI = 'wiki '

export const isOfficial = (packed: string): boolean => !packed.startsWith(OF_WIKI)

const PACKED = /^([0-9a-f]{10}) (?:-|([1-4])x([1-4])(L1)?) ([A-Za-z0-9_/-]+)$/

/** The index keeps only what changes from one address to the next: the site's own seal, the size in
 *  the bag and the drawing's file. Null for anything it did not write. */
export function pictureAddress(packed: string): string | null {
  if (!isOfficial(packed)) {
    const file = packed.slice(OF_WIKI.length)
    return ON_WIKI.test(file) ? `${WIKI_PICTURES}${file}.png` : null
  }
  const [, seal, w, h, level, file] = PACKED.exec(packed) ?? []
  if (!seal || !file) {
    return null
  }
  const asked = {
    f: `2DItems/${file}`,
    ...(w && { w: Number(w), h: Number(h) }),
    scale: 1,
    realm: 'poe2',
    ...(level && { level: 1 })
  }
  // The flasks, drawn full, are another kind of picture for the site.
  const what = btoa(JSON.stringify([level ? 9 : 25, 14, asked]))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  return `${PICTURE_ORIGIN}/gen/image/${what}/${seal}/${file.slice(file.lastIndexOf('/') + 1)}.png`
}

/** What `pictureAddress` turns back into exactly this address, or null when nothing does. */
export function packAddress(address: string): string | null {
  if (address.startsWith(WIKI_PICTURES)) {
    const packed = `${OF_WIKI}${address.slice(WIKI_PICTURES.length).replace(/\.png$/, '')}`
    return pictureAddress(packed) === address ? packed : null
  }
  const [, what = '', seal] = /\/gen\/image\/([\w-]+)\/([0-9a-f]+)\//.exec(address) ?? []
  try {
    const [, , asked] = JSON.parse(atob(what.replaceAll('-', '+').replaceAll('_', '/')))
    const size = asked.w ? `${asked.w}x${asked.h}${asked.level ? 'L1' : ''}` : '-'
    const packed = `${seal} ${size} ${String(asked.f).replace(/^2DItems\//, '')}`
    return pictureAddress(packed) === address ? packed : null
  } catch {
    return null
  }
}

export const isOnWiki = (address: string): boolean =>
  address.startsWith(WIKI_PICTURES) && packAddress(address) !== null

/** The wiki has only the drawing of the skill for some gems: a square, and not the stone. */
export const isSkillDrawing = (address: string): boolean => address.endsWith('_skill_icon.png')
