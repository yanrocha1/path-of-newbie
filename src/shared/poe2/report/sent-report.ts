/** What a sent report is on the wire and in the service's storage. The app, the service (`relatos/`)
 *  and the script that reads the reports share this file, so it depends on nothing.
 *  Four bytes with the size of the head, the head in JSON, then the pictures one after the other. */

export const SENT_REPORT_TYPE = 'application/x-path-of-newbie-report'
export const SENT_REPORT_LIMITS = {
  photos: 3,
  bytes: 12 * 1024 * 1024,
  headBytes: 1024 * 1024
} as const

export type SentReport = {
  /** The report's own number: the service keeps one of each. It says nothing of who sent it. */
  id: string
  text: string
  /** The build and the conversation, when the person ticked them. */
  extras: string | null
  photos: Uint8Array[]
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const SIZE_BYTES = 4
const VERSION = 1
const HEAD_FIELDS = 'extras,id,photos,text,v'

export function isReportNumber(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value)
}

const MAX_SIDE = 12_000
const MAX_PIXELS = 50_000_000
const FRAMES = [0xc0, 0xc1, 0xc2]
const SCAN = 0xda
const MARK = 0xff
const END = 0xd9

/** Where the picture itself begins, after a header that tells its size; null for any other bytes. */
function startOfScan(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let hasSize = false
  let at = 2
  while (at + 9 < bytes.length && bytes[at] === MARK) {
    const kind = view.getUint8(at + 1)
    const length = view.getUint16(at + 2)
    if (kind < 0xc0 || (kind >= 0xd0 && kind <= END) || length < 2) {
      return null
    }
    if (FRAMES.includes(kind)) {
      const [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)]
      hasSize =
        Math.min(width, height) > 0 &&
        Math.max(width, height) <= MAX_SIDE &&
        width * height <= MAX_PIXELS
    }
    at += 2 + length
    if (kind === SCAN) {
      return hasSize && at < bytes.length ? at : null
    }
  }
  return null
}

/** A JPEG, the only kind the app sends, by what it holds and never by a name. It ends once, where the
 *  file does: nothing hides behind it, and it does not open into a huge one. */
export function isPhoto(bytes: Uint8Array): boolean {
  const end = bytes.length - 2
  if (bytes[0] !== MARK || bytes[1] !== 0xd8 || bytes[end] !== MARK || bytes[end + 1] !== END) {
    return false
  }
  const start = startOfScan(bytes)
  if (start === null || start > end) {
    return false
  }
  let at = bytes.indexOf(MARK, start)
  while (at < end && bytes[at + 1] !== END) {
    at = bytes.indexOf(MARK, at + 1)
  }
  return at === end
}

export function packReport({ id, text, extras, photos }: SentReport): Uint8Array<ArrayBuffer> {
  const sizes = photos.map((photo) => photo.byteLength)
  const head = new TextEncoder().encode(
    JSON.stringify({ v: VERSION, id, text, extras, photos: sizes })
  )
  const start = SIZE_BYTES + head.byteLength
  const packed = new Uint8Array(start + sizes.reduce((total, size) => total + size, 0))
  new DataView(packed.buffer).setUint32(0, head.byteLength)
  packed.set(head, SIZE_BYTES)
  let at = start
  for (const photo of photos) {
    packed.set(photo, at)
    at += photo.byteLength
  }
  return packed
}

function readHead(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const head: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    return typeof head === 'object' && head !== null && !Array.isArray(head) ? { ...head } : null
  } catch {
    return null
  }
}

const isSize = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0

/** Null for anything but a whole report with nothing left over. */
export function unpackReport(bytes: Uint8Array): SentReport | null {
  if (bytes.byteLength <= SIZE_BYTES || bytes.byteLength > SENT_REPORT_LIMITS.bytes) {
    return null
  }
  const headBytes = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)
  const start = SIZE_BYTES + headBytes
  if (headBytes > SENT_REPORT_LIMITS.headBytes || start > bytes.byteLength) {
    return null
  }
  const head = readHead(bytes.subarray(SIZE_BYTES, start))
  if (!head || Object.keys(head).toSorted().join() !== HEAD_FIELDS || head.v !== VERSION) {
    return null
  }
  const { id, text, extras, photos: sizes } = head
  if (
    !isReportNumber(id) ||
    typeof text !== 'string' ||
    text.trim() === '' ||
    (extras !== null && typeof extras !== 'string') ||
    !Array.isArray(sizes) ||
    sizes.length > SENT_REPORT_LIMITS.photos ||
    !sizes.every(isSize)
  ) {
    return null
  }
  const photos: Uint8Array[] = []
  let at = start
  for (const size of sizes) {
    photos.push(bytes.subarray(at, at + size))
    at += size
  }
  return at === bytes.byteLength && photos.every(isPhoto) ? { id, text, extras, photos } : null
}
