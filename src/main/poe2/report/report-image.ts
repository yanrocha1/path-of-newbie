const MAX_SIDE = 12_000
const MAX_PIXELS = 50_000_000
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export type ImageSize = { width: number; height: number }

function jpegSize(view: DataView): ImageSize | null {
  let at = 2
  while (at + 9 < view.byteLength && view.getUint8(at) === 0xff) {
    const marker = view.getUint8(at + 1)
    if (marker === 0xff) {
      at += 1
      continue
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isFrame) {
      return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) }
    }
    at += 2 + view.getUint16(at + 2)
  }
  return null
}

/** Read from the first bytes, so a small file that opens into a huge picture is never opened. */
export function acceptedImageSize(bytes: Uint8Array): ImageSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let size: ImageSize | null = null
  if (bytes.byteLength > 24 && PNG_START.every((byte, index) => bytes[index] === byte)) {
    size = { width: view.getUint32(16), height: view.getUint32(20) }
  } else if (bytes.byteLength > 4 && view.getUint16(0) === 0xffd8) {
    size = jpegSize(view)
  }
  return size &&
    size.width > 0 &&
    size.height > 0 &&
    Math.max(size.width, size.height) <= MAX_SIDE &&
    size.width * size.height <= MAX_PIXELS
    ? size
    : null
}
