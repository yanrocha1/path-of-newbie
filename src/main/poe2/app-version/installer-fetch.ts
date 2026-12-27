import { createHash } from 'node:crypto'
import { open, rm, type FileHandle } from 'node:fs/promises'
import {
  isReleaseAddress,
  type ReleaseToGet,
  type UpdateProblem
} from '../../../shared/poe2/app-version'

const MOST_REDIRECTS = 4
/** Less than `LEAST_BYTES` in this long: the internet is gone, whatever the connection says. One byte now
 *  and then would hold the download for ever. The person is told well before it, and it may come back. */
const SILENCE_MS = 120_000
const LEAST_BYTES = 256 * 1024

export class UpdateStopped extends Error {
  constructor(
    readonly why: UpdateProblem,
    cause?: unknown
  ) {
    super(`the update stopped: ${why}`, { cause })
  }
}

type Asked = {
  readonly release: ReleaseToGet
  /** Where it is written. Whoever asked takes away what is left of a file that did not come. */
  readonly path: string
  readonly signal: AbortSignal
  readonly onBytes: (bytes: number) => void
  readonly fetchFn?: typeof fetch
  readonly silenceMs?: number
  readonly leastBytes?: number
}

/** Asks with the same words as everyone, and follows only to where GitHub keeps its files. */
async function askFor(link: string, signal: AbortSignal, fetchFn: typeof fetch): Promise<Response> {
  let url = link
  for (let hop = 0; hop <= MOST_REDIRECTS; hop += 1) {
    if (!isReleaseAddress(url)) {
      throw new UpdateStopped('place')
    }
    const response = await fetchFn(url, {
      redirect: 'manual',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal,
      headers: {
        'User-Agent': 'PathOfNewbie',
        Accept: 'application/octet-stream',
        'Accept-Encoding': 'identity'
      }
    })
    if (response.ok) {
      return response
    }
    await response.body?.cancel().catch(() => undefined)
    const next = response.headers.get('location')
    if (response.status < 300 || response.status >= 400 || !next) {
      throw new UpdateStopped('internet', new Error(`the installer answered ${response.status}`))
    }
    if (!URL.canParse(next, url)) {
      throw new UpdateStopped('place')
    }
    url = new URL(next, url).href
  }
  throw new UpdateStopped('place')
}

const onDisk = <T>(work: Promise<T>): Promise<T> =>
  work.catch((error: unknown) => {
    throw new UpdateStopped('disk', error)
  })

async function take(
  response: Response,
  file: FileHandle,
  wanted: ReleaseToGet['file'],
  onBytes: (bytes: number) => void
): Promise<void> {
  const told = response.headers.get('content-length')
  if (told !== null && Number(told) !== wanted.size) {
    throw new UpdateStopped('wrong')
  }
  const reader = response.body?.getReader()
  const hash = createHash('sha256')
  let total = 0
  try {
    while (reader) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      total += value.byteLength
      if (total > wanted.size) {
        throw new UpdateStopped('wrong')
      }
      hash.update(value)
      await onDisk(file.appendFile(value))
      onBytes(total)
    }
  } finally {
    // Not awaited: a connection that went silent may never say it is closed.
    void reader?.cancel().catch(() => undefined)
  }
  if (total < wanted.size) {
    throw new UpdateStopped('internet', new Error('the installer came cut'))
  }
  if (hash.digest('hex') !== wanted.sha256) {
    throw new UpdateStopped('wrong')
  }
  await onDisk(file.sync())
}

/** Writes the published installer, and only that one: another size, other bytes or another place stop
 *  it with the reason. */
export async function fetchInstaller(asked: Asked): Promise<void> {
  const { release, path, signal, onBytes, fetchFn = fetch } = asked
  const { silenceMs = SILENCE_MS, leastBytes = LEAST_BYTES } = asked
  const silence = new AbortController()
  const timer = setTimeout(() => silence.abort(), silenceMs)
  const both = AbortSignal.any([signal, silence.signal])
  try {
    const response = await askFor(release.link, both, fetchFn)
    // Always a new file: one already there could be a link to another of the person's files.
    await onDisk(rm(path, { recursive: true, force: true }))
    const file = await onDisk(open(path, 'wx'))
    let counted = 0
    try {
      await take(response, file, release.file, (bytes) => {
        if (bytes - counted >= leastBytes) {
          counted = bytes
          timer.refresh()
        }
        onBytes(bytes)
      })
    } catch (error) {
      await file.close().catch(() => undefined)
      throw error
    }
    await onDisk(file.close())
  } catch (error) {
    throw error instanceof UpdateStopped ? error : new UpdateStopped('internet', error)
  } finally {
    clearTimeout(timer)
    // A connection left open by any of the stops above goes too.
    silence.abort()
  }
}
