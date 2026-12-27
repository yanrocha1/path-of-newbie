import { createHash } from 'node:crypto'
import { NEVER_SINK_PROJECT } from '../../../shared/poe2/session-help/never-sink'
import { placeInName, PLACES } from './whole-filter'
import { versionIn } from './versions'

// The only place that asks for NeverSink's filter: of one project, by https, and with nothing of the
// person, of this PC or of the build in the question.

const PAGE = `https://github.com/${NEVER_SINK_PROJECT}/releases/latest`
const RELEASE = `/${NEVER_SINK_PROJECT}/releases/tag/`
const listOf = (version: string): string =>
  `https://api.github.com/repos/${NEVER_SINK_PROJECT}/contents?ref=${encodeURIComponent(version)}`
const fileOf = (version: string, name: string): string =>
  `https://raw.githubusercontent.com/${NEVER_SINK_PROJECT}/${encodeURIComponent(version)}/${encodeURIComponent(name)}`

const ASK_MS = 10_000
/** Of all the files together: the AI, who may be waiting, is given up on after a minute. */
const GET_MS = 45_000
const MOST_LIST_BYTES = 1024 * 1024
const MOST_FILTER_BYTES = 4 * 1024 * 1024
const MOST_LICENCE_BYTES = 32 * 1024

const PRETEND = /^http:\/\/127\.0\.0\.1:\d+\/?$/

/** How the project is asked, or null to ask nobody. A test copy may be given a pretend site of this same
 *  PC, and one that runs hidden never asks the real one. */
export function neverSinkFetch(isReal: boolean, env: NodeJS.ProcessEnv): typeof fetch | null {
  if (isReal) {
    return globalThis.fetch
  }
  const pretend = env.POE2_PRETEND_NEVERSINK
  if (!pretend) {
    return env.ORCA_BACKGROUND_LAUNCH === '1' ? null : globalThis.fetch
  }
  return PRETEND.test(pretend)
    ? (input, init) => {
        const { host, pathname, search } = new URL(String(input))
        return globalThis.fetch(`${new URL(pretend).origin}/${host}${pathname}${search}`, init)
      }
    : null
}

const optionsOf = (signal: AbortSignal): RequestInit => ({
  redirect: 'manual',
  credentials: 'omit',
  referrerPolicy: 'no-referrer',
  signal,
  headers: { 'User-Agent': 'PathOfNewbie', Accept: '*/*' }
})

async function bytesWithin(response: Response, most: number): Promise<Buffer> {
  const chunks: Uint8Array[] = []
  let total = 0
  const reader = response.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    total += value.byteLength
    if (total > most) {
      await reader.cancel().catch(() => undefined)
      throw new Error('the answer is too large')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

type Listed = { readonly name: string; readonly sha: string }
export type GottenFilter = { readonly place: number; readonly name: string; readonly text: string }
export type GottenVersion = {
  readonly version: string
  readonly filters: readonly GottenFilter[]
  /** As the project has it; null when it has no such file. */
  readonly licence: string | null
}

/** By git's own sum of a file: one cut short, or changed on the way, has another. */
const gitSum = (bytes: Buffer): string =>
  createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')

function filesIn(raw: unknown): readonly Listed[] {
  if (!Array.isArray(raw)) {
    throw new Error('the list of files is not a list')
  }
  return raw.flatMap((one: unknown) => {
    const { name, sha, type } = (one ?? {}) as Record<string, unknown>
    return type === 'file' &&
      typeof name === 'string' &&
      // oxlint-disable-next-line no-control-regex -- none of these can be part of a file name.
      !/[\\/\u0000-\u001F]/.test(name) &&
      typeof sha === 'string' &&
      /^[0-9a-f]{40}$/.test(sha)
      ? [{ name, sha }]
      : []
  })
}

export function neverSinkSite(fetchFn: typeof fetch) {
  async function read(address: string, most: number, signal: AbortSignal): Promise<Buffer> {
    const response = await fetchFn(address, optionsOf(signal))
    // A move to another place is not followed either.
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined)
      throw new Error(`the project answered ${response.status}`)
    }
    return bytesWithin(response, most)
  }
  async function whole({ name, sha }: Listed, version: string, most: number, signal: AbortSignal) {
    const bytes = await read(fileOf(version, name), most, signal)
    if (gitSum(bytes) !== sha) {
      throw new Error('a file did not come whole')
    }
    return bytes.toString('utf8')
  }

  return {
    /** The page of the last release only says where that one is: nothing of it has to be read. */
    async newest(signal: AbortSignal): Promise<string> {
      const patience = AbortSignal.any([signal, AbortSignal.timeout(ASK_MS)])
      const response = await fetchFn(PAGE, optionsOf(patience))
      await response.body?.cancel().catch(() => undefined)
      const { origin, pathname } = new URL(response.headers.get('location') ?? '', PAGE)
      const version =
        response.status >= 300 &&
        response.status < 400 &&
        origin === new URL(PAGE).origin &&
        pathname.startsWith(RELEASE)
          ? versionIn(decodeURIComponent(pathname.slice(RELEASE.length)))
          : null
      if (!version) {
        throw new Error('the project did not say its last version')
      }
      return version
    },
    /** The seven of the standard style, which are the ones beside the licence and not in a folder. */
    async get(version: string, signal: AbortSignal): Promise<GottenVersion> {
      const patience = AbortSignal.any([signal, AbortSignal.timeout(GET_MS)])
      const listed = filesIn(
        JSON.parse((await read(listOf(version), MOST_LIST_BYTES, patience)).toString('utf8'))
      )
      const chosen = PLACES.map((place) => {
        const [only, ...more] = listed.filter(({ name }) => placeInName(name)?.place === place)
        if (!only || more.length > 0) {
          throw new Error('the seven filters are not there')
        }
        return { ...only, ...placeInName(only.name)! }
      })
      const licence = listed.find(({ name }) => /^LICEN[CS]E(?:\.(?:md|txt))?$/i.test(name))
      const [text, ...filters] = await Promise.all([
        licence ? whole(licence, version, MOST_LICENCE_BYTES, patience) : null,
        ...chosen.map(async (one) => ({
          place: one.place,
          name: one.level,
          text: await whole(one, version, MOST_FILTER_BYTES, patience)
        }))
      ] as const)
      return { version, filters, licence: text }
    }
  }
}
export type NeverSinkSite = ReturnType<typeof neverSinkSite>
