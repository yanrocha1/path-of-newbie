import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { isOnWiki, PICTURE_ORIGIN } from './picture-address'
import { MOST_PHOTO_BYTES, MOST_PICTURE_BYTES, pictureType } from './picture-bytes'

const LONGEST_WAIT_MS = 20_000
/** The site refuses, or asks for less. */
const STOP = new Set([401, 403, 429, 451, 503])

export type PictureAnswer =
  | { readonly is: 'picture'; readonly bytes: Buffer }
  /** `away`: the site did not answer, or not to the end. It says nothing of the picture. */
  | { readonly is: 'nothing' | 'stop' | 'away' }

const NOTHING: PictureAnswer = { is: 'nothing' }

async function readUpTo(response: Response, most: number): Promise<Buffer | null> {
  const parts: Uint8Array[] = []
  let total = 0
  const reader = response.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    total += value.byteLength
    if (total > most) {
      await reader.cancel().catch(() => {})
      return null
    }
    parts.push(value)
  }
  return Buffer.concat(parts, total)
}

/** One picture from the game's own site or the PoE2 Wiki, and from nowhere else: a page that sends elsewhere is not
 *  followed. The request says which program asks, and nothing of who is using it. */
export async function requestPicture(
  address: string,
  send: (url: string, init: RequestInit) => Promise<Response>,
  stopped: AbortSignal
): Promise<PictureAnswer> {
  const isPhoto = isOnWiki(address)
  if (new URL(address).origin !== PICTURE_ORIGIN && !isPhoto) {
    return NOTHING
  }
  const most = isPhoto ? MOST_PHOTO_BYTES : MOST_PICTURE_BYTES
  try {
    const response = await send(address, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([stopped, AbortSignal.timeout(LONGEST_WAIT_MS)]),
      headers: {
        'User-Agent': `${POE2_APP_IDENTITY.executableName}/1.0 (game pictures)`,
        Accept: isPhoto ? 'image/webp,image/png,image/jpeg' : 'image/webp,image/png',
        // Otherwise it would be the person's.
        'Accept-Language': 'en'
      }
    })
    const isTooBig = Number(response.headers.get('content-length')) > most
    if (response.status !== 200 || isTooBig) {
      await response.body?.cancel().catch(() => {})
      return STOP.has(response.status) ? { is: 'stop' } : NOTHING
    }
    const bytes = await readUpTo(response, most)
    return bytes && pictureType(bytes, isPhoto) ? { is: 'picture', bytes } : NOTHING
  } catch {
    return { is: 'away' }
  }
}
