/** The one address the app asks by itself: a small public file that says which version is the newest. */
export const VERSION_FILE_URL =
  'https://gist.githubusercontent.com/yanrocha1/e74b3f07fe250edd207e9805a1d0e85d/raw/path-of-newbie.json'

/** Where the installer may be: the person's own browser opens it. The app itself downloads only from
 *  `isReleaseAddress`. */
export const DOWNLOAD_HOSTS: readonly string[] = [
  'drive.google.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
]

const RELEASE_FILE_HOSTS: readonly string[] = [
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
]
const RELEASE_FILE = /^\/[\w.-]+\/[\w.-]+\/releases\/download\/[^/]+\/[^/]+$/

const LONGEST_LINK = 500
/** The address GitHub sends to is signed, so it is a long one. */
const LONGEST_HOP = 4_000
const MOST_NOTES = 3
const LONGEST_NOTE = 140
const LARGEST_FILE = 4 * 1024 ** 3
/** Ours is a sixth of this. */
const LARGEST_DOWNLOAD = 1024 ** 3
const VERSION = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/
const SHA256 = /^[0-9a-f]{64}$/

export type VersionNotes = { readonly pt: readonly string[]; readonly en: readonly string[] }

export type NewestVersion = {
  readonly version: string
  readonly link: string
  /** What the downloaded file has to be. Null when the file does not say it. */
  readonly file: { readonly sha256: string; readonly size: number } | null
  readonly notes: VersionNotes
}

/** A version the app itself may download: from GitHub Releases, with its size and sha256 told. */
export type ReleaseToGet = {
  readonly version: string
  readonly link: string
  readonly file: { readonly sha256: string; readonly size: number }
}

/** Whether the first is a later version. False when any of the two is not a version. */
export function isLaterVersion(version: string, than: string): boolean {
  const [a, b] = [VERSION.exec(version), VERSION.exec(than)]
  if (!a || !b) {
    return false
  }
  const part = [1, 2, 3].find((n) => a[n] !== b[n])
  return part !== undefined && Number(a[part]) > Number(b[part])
}

function isPlainHttps(url: URL): boolean {
  return url.protocol === 'https:' && url.port === '' && url.username === '' && url.password === ''
}

/** Whether the app itself may ask this address for the installer. GitHub Releases, and the two places
 *  GitHub sends to for the bytes: Google Drive gives a page, so it stays with the browser. */
export function isReleaseAddress(raw: string): boolean {
  if (raw.length > LONGEST_HOP || !URL.canParse(raw)) {
    return false
  }
  const url = new URL(raw)
  return (
    isPlainHttps(url) &&
    (RELEASE_FILE_HOSTS.includes(url.hostname) ||
      (url.hostname === 'github.com' && RELEASE_FILE.test(url.pathname)))
  )
}

/** The version as the app may download it, or null when only the browser may. */
export function releaseToGet(newest: NewestVersion | null): ReleaseToGet | null {
  const { version, link, file } = newest ?? {}
  return version &&
    link &&
    file &&
    file.size <= LARGEST_DOWNLOAD &&
    new URL(link).hostname === 'github.com' &&
    isReleaseAddress(link)
    ? { version, link, file }
    : null
}

function downloadLink(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > LONGEST_LINK) {
    return null
  }
  try {
    const url = new URL(raw)
    return isPlainHttps(url) && DOWNLOAD_HOSTS.includes(url.hostname) ? url.href : null
  } catch {
    return null
  }
}

/** Plain words in one line. Marks nobody sees could turn a sentence around. */
function notesIn(raw: unknown): string[] {
  return (Array.isArray(raw) ? raw.slice(0, MOST_NOTES) : [])
    .filter((note): note is string => typeof note === 'string')
    .map((note) =>
      note
        .slice(0, LONGEST_NOTE * 4)
        .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .map((note) => {
      const letters = [...note]
      return letters.length > LONGEST_NOTE
        ? `${letters
            .slice(0, LONGEST_NOTE - 1)
            .join('')
            .trimEnd()}…`
        : note
    })
}

/** Reads the public file as anyone's text. `none`: it has nothing to tell. `bad`: it is not what the
 *  app expects, so nothing in it is used. */
export function readVersionFile(text: string): NewestVersion | 'none' | 'bad' {
  let raw: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return 'bad'
    }
    raw = parsed as Record<string, unknown>
  } catch {
    return 'bad'
  }
  if (raw.schema !== 1) {
    return 'bad'
  }
  if (raw.version === null) {
    return 'none'
  }
  const link = downloadLink(raw.link)
  if (typeof raw.version !== 'string' || !VERSION.test(raw.version) || !link) {
    return 'bad'
  }
  const { sha256, size } = raw
  const isFile =
    typeof sha256 === 'string' &&
    SHA256.test(sha256.toLowerCase()) &&
    typeof size === 'number' &&
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= LARGEST_FILE
  const notes = (raw.notes ?? {}) as Record<string, unknown>
  return {
    version: raw.version,
    link,
    file: isFile ? { sha256: sha256.toLowerCase(), size } : null,
    notes: { pt: notesIn(notes['pt-BR']), en: notesIn(notes.en) }
  }
}
