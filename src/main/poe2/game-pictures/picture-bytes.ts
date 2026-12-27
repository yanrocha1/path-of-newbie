export const MOST_PICTURE_BYTES = 300 * 1024
const MOST_PIXELS = 2048

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const fits = (width: number, height: number): boolean =>
  width > 0 && height > 0 && width <= MOST_PIXELS && height <= MOST_PIXELS

function isPng(bytes: Buffer): boolean {
  if (
    bytes.length < 45 ||
    !bytes.subarray(0, 8).equals(PNG_START) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('latin1', 12, 16) !== 'IHDR' ||
    !fits(bytes.readUInt32BE(16), bytes.readUInt32BE(20))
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

function isWebp(bytes: Buffer): boolean {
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
      return fits(bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1)
    case 'VP8L': {
      const size = bytes.readUInt32LE(21)
      return bytes[20] === 0x2f && fits((size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1)
    }
    case 'VP8 ':
      return (
        bytes.readUIntBE(23, 3) === 0x9d012a &&
        fits(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff)
      )
    default:
      return false
  }
}

/** What the bytes really are, whatever the site called them; null when they are no picture. */
export function pictureType(bytes: Buffer): 'image/png' | 'image/webp' | null {
  if (bytes.length > MOST_PICTURE_BYTES) {
    return null
  }
  return isPng(bytes) ? 'image/png' : isWebp(bytes) ? 'image/webp' : null
}
