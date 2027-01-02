export const MOST_PICTURE_BYTES = 300 * 1024
const MOST_PIXELS = 2048
/** A photo of the wiki, of a screen or a thing of the game, is larger than an icon. */
export const MOST_PHOTO_BYTES = 4 * 1024 * 1024
const MOST_PHOTO_PIXELS = 4096

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const fits = (width: number, height: number, most = MOST_PIXELS): boolean =>
  width > 0 && height > 0 && width <= most && height <= most

function isPng(bytes: Buffer, most: number): boolean {
  if (
    bytes.length < 45 ||
    !bytes.subarray(0, 8).equals(PNG_START) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('latin1', 12, 16) !== 'IHDR' ||
    !fits(bytes.readUInt32BE(16), bytes.readUInt32BE(20), most)
  ) {
    return false
  }
  // From piece to piece, the last one has to end where the file does.
  for (let at = 8; at + 12 <= bytes.length;) {
    const next = at + 12 + bytes.readUInt32BE(at)
    if (bytes.toString('latin1', at + 4, at + 8) === 'IEND') {
      return next === bytes.length
    }
    at = next
  }
  return false
}

/** From piece to piece up to the picture itself, and the end where the file ends. */
function isJpeg(bytes: Buffer, most: number): boolean {
  if (
    bytes.length < 20 ||
    bytes.readUIntBE(0, 3) !== 0xffd8ff ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  ) {
    return false
  }
  let size = false
  for (let at = 2; at + 9 < bytes.length && bytes[at] === 0xff;) {
    const mark = bytes[at + 1]!
    if (mark === 0xda) {
      return size
    }
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) {
      size = fits(bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5), most)
    }
    at += 2 + bytes.readUInt16BE(at + 2)
  }
  return false
}

function isWebp(bytes: Buffer, most: number): boolean {
  if (
    bytes.length < 30 ||
    bytes.toString('latin1', 0, 4) !== 'RIFF' ||
    bytes.toString('latin1', 8, 12) !== 'WEBP' ||
    bytes.readUInt32LE(4) + 8 !== bytes.length
  ) {
    return false
  }
  switch (bytes.toString('latin1', 12, 16)) {
    case 'VP8X':
      return fits(bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1, most)
    case 'VP8L': {
      const size = bytes.readUInt32LE(21)
      return bytes[20] === 0x2f && fits((size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1, most)
    }
    case 'VP8 ':
      return (
        bytes.readUIntBE(23, 3) === 0x9d012a &&
        fits(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff, most)
      )
    default:
      return false
  }
}

/** What the bytes really are, whatever the site called them; null when they are no picture.
 *  `isPhoto`: from the wiki, where a picture may be larger and a JPEG. */
export function pictureType(
  bytes: Buffer,
  isPhoto = false
): 'image/png' | 'image/webp' | 'image/jpeg' | null {
  if (bytes.length > (isPhoto ? MOST_PHOTO_BYTES : MOST_PICTURE_BYTES)) {
    return null
  }
  const most = isPhoto ? MOST_PHOTO_PIXELS : MOST_PIXELS
  return isPng(bytes, most)
    ? 'image/png'
    : isWebp(bytes, most)
      ? 'image/webp'
      : isPhoto && isJpeg(bytes, most)
        ? 'image/jpeg'
        : null
}
