/** What a sent report is on the wire and in the service's storage. The app, the service (`relatos/`)
 *  and the script that reads the reports share this file, so it depends on nothing.
 *  Four bytes with the size of the head, the head in JSON, then the pictures one after the other. Up to
 *  0.12.1 the texts are in the head. Since then they come right after it, so the service opens a head of
 *  a few words and passes the rest on: its plan gives it 10 ms. */

export const SENT_REPORT_TYPE = 'application/x-path-of-newbie-report'
export const SENT_REPORT_LIMITS = {
  photos: 3,
  /** What the apps up to 0.12.1 may send. */
  bytes: 12 * 1024 * 1024,
  /** All that comes before the pictures. */
  wordBytes: 1024 * 1024
} as const

/** Of each WebP, all the apps send after 0.12.1. The window aims at 250 KB. */
export const SENT_PHOTO_LIMITS = { bytes: 300 * 1024, width: 1600, height: 4000 } as const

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
  /** Missing in what the apps up to 0.12.1 send. */
  about?: SentAbout
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export const SIZE_BYTES = 4
const MOST_HEAD_BYTES = 4096
const OLD_FIELDS = 'extras,id,photos,text,v'
const FIELDS = 'about,extras,id,photos,text,v'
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

/** A JPEG, the only kind the apps up to 0.12.1 send, by what it holds and never by a name. It ends once, where the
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

const RIFF = 0x52494646
const WEBP = 0x57454250
const VP8 = 0x56503820
const WEBP_START = 20

/** The size in the first frame of the only kind of WebP the app sends; null for anything else. */
function frameSize(bytes: Uint8Array, at: number): { width: number; height: number } | null {
  if (at + 10 > bytes.length || bytes[at + 3] !== 0x9d || bytes[at + 4] !== 1) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const [width, height] = [view.getUint16(at + 6, true), view.getUint16(at + 8, true)]
  return bytes[at + 5] === 0x2a ? { width: width & 0x3fff, height: height & 0x3fff } : null
}

/** A WebP with one picture and no other part: no place, no camera, nothing after its end. */
export function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < WEBP_START || bytes.length > SENT_PHOTO_LIMITS.bytes) {
    return false
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const length = view.getUint32(16, true)
  const size = frameSize(bytes, WEBP_START)
  return (
    view.getUint32(0) === RIFF &&
    view.getUint32(4, true) === bytes.length - 8 &&
    view.getUint32(8) === WEBP &&
    view.getUint32(12) === VP8 &&
    WEBP_START + length + (length % 2) === bytes.length &&
    size !== null &&
    Math.min(size.width, size.height) > 0 &&
    size.width <= SENT_PHOTO_LIMITS.width &&
    size.height <= SENT_PHOTO_LIMITS.height
  )
}

/** Only the picture of a WebP: whatever else the file says of where it came from stays behind. */
export function plainWebp(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes.length < WEBP_START) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = 12
  while (at + 8 <= bytes.length && view.getUint32(at) !== VP8) {
    const length = view.getUint32(at + 4, true)
    at += 8 + length + (length % 2)
  }
  if (at + 8 > bytes.length) {
    return null
  }
  const length = view.getUint32(at + 4, true)
  const end = at + 8 + length + (length % 2)
  if (end > bytes.length) {
    return null
  }
  const plain = new Uint8Array(12 + end - at)
  plain.set(bytes.subarray(0, 12))
  plain.set(bytes.subarray(at, end), 12)
  new DataView(plain.buffer).setUint32(4, plain.length - 8, true)
  return isWebp(plain) ? plain : null
}

const asText = (bytes: Uint8Array): string =>
  new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)

function readHead(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const head: unknown = JSON.parse(asText(bytes))
    return typeof head === 'object' && head !== null && !Array.isArray(head) ? { ...head } : null
  } catch {
    return null
  }
}

const isSize = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0
const isSizes = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= SENT_REPORT_LIMITS.photos && value.every(isSize)

export type SentLabel = {
  id: string
  /** How many bytes each picture has, in the order they come. */
  sizes: number[]
  about?: SentAbout
}
type NewLabel = SentLabel & { textAt: number; extrasAt: number | null; end: number }

function readNewLabel(bytes: Uint8Array, headEnd: number): NewLabel | null {
  const head = readHead(bytes.subarray(SIZE_BYTES, headEnd))
  if (!head || head.v !== 2 || fieldsOf(head) !== FIELDS) {
    return null
  }
  const { id, text, extras, photos: sizes, about } = head
  if (
    !isReportNumber(id) ||
    !isAbout(about) ||
    !isSize(text) ||
    (extras !== null && !isSize(extras)) ||
    !isSizes(sizes) ||
    sizes.some((size) => size > SENT_PHOTO_LIMITS.bytes)
  ) {
    return null
  }
  const end = headEnd + text + (extras ?? 0)
  const extrasAt = extras === null ? null : headEnd + text
  return end <= SENT_REPORT_LIMITS.wordBytes
    ? { id, sizes, about, textAt: headEnd, extrasAt, end }
    : null
}

const OLD_START = /^\{"v":1,"id":"([0-9a-f-]{36})","text":"/
const OLD_END = /[l"],"photos":\[((?:\d{1,8}(?:,\d{1,8}){0,2})?)\]\}$/
const letters = (bytes: Uint8Array): string => new TextDecoder('latin1').decode(bytes)

/** By its two ends, as the apps up to 0.12.1 write it: the texts between them may be a megabyte. */
function readOldLabel(bytes: Uint8Array): SentLabel | null {
  const id = OLD_START.exec(letters(bytes.subarray(SIZE_BYTES, SIZE_BYTES + 80)))?.[1]
  const sizes = OLD_END.exec(letters(bytes.subarray(-60)))?.[1]
  const list = sizes ? sizes.split(',').map(Number) : []
  return sizes !== undefined && isReportNumber(id) && isSizes(list) ? { id, sizes: list } : null
}

const isOld = (bytes: Uint8Array): boolean => letters(bytes.subarray(SIZE_BYTES, 11)) === '{"v":1,'
const headEndOf = (bytes: Uint8Array): number =>
  SIZE_BYTES + new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)

/** How many bytes come before the pictures, as far as its start tells: it says how many more to read,
 *  and is asked again with them. Null when it is no report. */
export function wordsEnd(bytes: Uint8Array): number | null {
  if (bytes.byteLength < SIZE_BYTES + 7) {
    return SIZE_BYTES + 7
  }
  const headEnd = headEndOf(bytes)
  if (isOld(bytes)) {
    return headEnd <= SENT_REPORT_LIMITS.wordBytes ? headEnd : null
  }
  if (headEnd > MOST_HEAD_BYTES) {
    return null
  }
  return bytes.byteLength < headEnd ? headEnd : (readNewLabel(bytes, headEnd)?.end ?? null)
}

/** What the service needs to count and to keep it. The texts are not looked at. */
export function readLabel(words: Uint8Array): SentLabel | null {
  if (wordsEnd(words) !== words.byteLength) {
    return null
  }
  return isOld(words) ? readOldLabel(words) : readNewLabel(words, headEndOf(words))
}

/** Where the pictures begin. */
export function startOfPhotos(bytes: Uint8Array): number | null {
  let end = wordsEnd(bytes)
  if (end !== null && end <= bytes.byteLength) {
    end = wordsEnd(bytes.subarray(0, end)) ?? null
  }
  return end !== null && end <= bytes.byteLength ? end : null
}

/** More than the service takes. */
export const isTooBig = (packed: Uint8Array): boolean =>
  packed.byteLength > SENT_REPORT_LIMITS.bytes || startOfPhotos(packed) === null

export type SentWords = Omit<SentReport, 'photos'> & { sizes: number[] }

/** All but the pictures, from what comes before them. */
export function readWords(bytes: Uint8Array): SentWords | null {
  const label = readLabel(bytes)
  if (!label) {
    return null
  }
  const { id, sizes, about } = label
  if (!about) {
    const head = readHead(bytes.subarray(SIZE_BYTES))
    const { text, extras } = head ?? {}
    return head &&
      fieldsOf(head) === OLD_FIELDS &&
      typeof text === 'string' &&
      text.trim() !== '' &&
      (extras === null || typeof extras === 'string')
      ? { id, text, extras, sizes }
      : null
  }
  const { textAt, extrasAt } = readNewLabel(bytes, headEndOf(bytes))!
  try {
    const text = asText(bytes.subarray(textAt, extrasAt ?? undefined))
    const extras = extrasAt === null ? null : asText(bytes.subarray(extrasAt))
    return text.trim() === '' ? null : { id, text, extras, sizes, about }
  } catch {
    return null
  }
}

/** Null for anything but a whole report with nothing left over. */
export function unpackReport(bytes: Uint8Array): SentReport | null {
  const start = startOfPhotos(bytes)
  const read = start === null || isTooBig(bytes) ? null : readWords(bytes.subarray(0, start))
  if (!read || start === null) {
    return null
  }
  const { sizes, ...words } = read
  const photos: Uint8Array[] = []
  let at = start
  for (const size of sizes) {
    photos.push(bytes.subarray(at, at + size))
    at += size
  }
  const isGood = words.about ? isWebp : isPhoto
  return at === bytes.byteLength && photos.every(isGood) ? { ...words, photos } : null
}
