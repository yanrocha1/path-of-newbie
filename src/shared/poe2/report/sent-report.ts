/** What a sent report is on the wire and in the service's storage. The app, the service (`relatos/`)
 *  and the script that reads the reports share this file, so it depends on nothing.
 *  Four bytes with the size of the head, the head in JSON, then the pictures one after the other. */

export const SENT_REPORT_TYPE = 'application/x-path-of-newbie-report'
export const SENT_REPORT_LIMITS = {
  photos: 3,
  bytes: 12 * 1024 * 1024,
  headBytes: 1024 * 1024
} as const

export const REPORT_KINDS = ['broken', 'number', 'idea'] as const
export type SentAbout = {
  kind: (typeof REPORT_KINDS)[number]
  /** These three are as the text says them, and null when the person took them out of it. */
  screen: string | null
  version: string | null
  error: string | null
  /** The secret's print. The secret itself stays on the person's PC. */
  lock: string
}

export type SentReport = {
  /** The report's own number: the service keeps one of each. It says nothing of who sent it. */
  id: string
  text: string
  /** The build and the conversation, when the person ticked them. */
  extras: string | null
  photos: Uint8Array[]
  /** Missing in what the apps up to 0.11 send. */
  about?: SentAbout
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const SIZE_BYTES = 4
/** 1 is what the apps up to 0.11 send, and is taken forever. */
const HEAD_FIELDS: Record<number, string> = {
  1: 'extras,id,photos,text,v',
  2: 'about,extras,id,photos,text,v'
}
const ABOUT_FIELDS = 'error,kind,lock,screen,version'
export const LONGEST_ERROR = 120
const LOCK = /^[0-9a-f]{64}$/

const fieldsOf = (value: object): string => Object.keys(value).toSorted().join()

/** Strangers may write here too: nothing in it can be long, or hold a line of its own. */
function isAbout(value: unknown): value is SentAbout {
  if (typeof value !== 'object' || value === null || fieldsOf(value) !== ABOUT_FIELDS) {
    return false
  }
  const { error, kind, lock, screen, version } = value as Record<string, unknown>
  return (
    REPORT_KINDS.some((one) => one === kind) &&
    typeof lock === 'string' &&
    LOCK.test(lock) &&
    (screen === null || (typeof screen === 'string' && /^[a-z-]{1,20}$/.test(screen))) &&
    (version === null || (typeof version === 'string' && /^[\w.+-]{1,40}$/.test(version))) &&
    (error === null ||
      (typeof error === 'string' &&
        error.trim() !== '' &&
        error.length <= LONGEST_ERROR &&
        !/\p{C}/u.test(error)))
  )
}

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

export function packReport({
  id,
  text,
  extras,
  photos,
  about
}: SentReport): Uint8Array<ArrayBuffer> {
  const sizes = photos.map((photo) => photo.byteLength)
  const head = new TextEncoder().encode(
    JSON.stringify({ v: about ? 2 : 1, id, text, extras, photos: sizes, about })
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
  if (!head || fieldsOf(head) !== HEAD_FIELDS[Number(head.v)] || typeof head.v !== 'number') {
    return null
  }
  const { id, text, extras, photos: sizes, about } = head
  if (
    !isReportNumber(id) ||
    (head.v === 2 && !isAbout(about)) ||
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
  if (at !== bytes.byteLength || !photos.every(isPhoto)) {
    return null
  }
  return { id, text, extras, photos, ...(isAbout(about) && { about }) }
}
