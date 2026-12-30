// The real service of `relatos/` on this same computer, over a storage kept in memory.
import { createServer, type RequestListener, type Server } from 'node:http'
import { createGate, type GateStorage } from '../../../../relatos/porteiro'
import {
  photosKept,
  receive,
  type ReportStorage,
  type ServiceSettings
} from '../../../../relatos/receber'

/** As Cloudflare's: neither one byte more nor one less. */
class PretendFixedLength extends TransformStream<Uint8Array, Uint8Array> {
  constructor(bytes: number) {
    let left = bytes
    super({
      transform(part, stream) {
        left -= part.byteLength
        if (left < 0) {
          throw new TypeError('more than was told')
        }
        stream.enqueue(part)
      },
      flush() {
        if (left > 0) {
          throw new TypeError('less than was told')
        }
      }
    })
  }
}
Object.assign(globalThis, { FixedLengthStream: PretendFixedLength })

/** A WebP as the window draws it. */
export function pretendPhoto(size = 64, width = 10, height = 10): Uint8Array {
  const bytes = new Uint8Array(size).fill(7)
  const view = new DataView(bytes.buffer)
  bytes.set(new TextEncoder().encode('RIFF'))
  view.setUint32(4, size - 8, true)
  bytes.set(new TextEncoder().encode('WEBPVP8 '), 8)
  view.setUint32(16, size - 20, true)
  bytes.set([0x9d, 1, 0x2a], 23)
  view.setUint16(26, width, true)
  view.setUint16(28, height, true)
  return bytes
}

/** A JPEG as the apps up to 0.12.1 draw it, from its header to its end, of this many bytes. */
export function oldPhoto(size = 64, width = 10, height = 10): Uint8Array {
  const frame = [
    0xff,
    0xc0,
    0,
    11,
    8,
    height >> 8,
    height & 255,
    width >> 8,
    width & 255,
    1,
    1,
    17,
    0
  ]
  const start = [
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    4,
    74,
    70,
    ...frame,
    0xff,
    0xda,
    0,
    8,
    1,
    1,
    0,
    0,
    63,
    0
  ]
  const bytes = new Uint8Array(size).fill(7)
  bytes.set(start)
  bytes.set([0xff, 0xd9], size - 2)
  return bytes
}

type Entry = { value: Uint8Array; expires: number; metadata: unknown }

export function pretendStorage(now: () => number = Date.now) {
  const entries = new Map<string, Entry>()
  const alive = (key: string): Entry | undefined => {
    const entry = entries.get(key)
    return entry && entry.expires > now() ? entry : undefined
  }
  /** What the owner's program writes, which this service only reads. */
  const states = new Map<string, string>()
  const storage: ReportStorage = {
    get: async (key) => states.get(key.slice('situacao:'.length)) ?? null,
    list: async ({ prefix }) => ({
      keys: [...entries.keys()].flatMap((key) =>
        key.startsWith(prefix) ? (alive(key) ?? []) : []
      ),
      list_complete: true
    }),
    put: async (key, value, options) => {
      entries.set(key, {
        value: new Uint8Array(await new Response(value as BodyInit).arrayBuffer()),
        expires: now() + options.expirationTtl * 1000,
        metadata: options.metadata
      })
    }
  }
  /** What the gate wrote, copied as Cloudflare does, and when it asked to be woken. */
  const counted = new Map<string, unknown>()
  const alarm: { at: number | null } = { at: null }
  const gateStorage: GateStorage = {
    get: async (key) => structuredClone(counted.get(key)),
    list: async ({ prefix }) =>
      structuredClone(new Map([...counted].filter(([key]) => key.startsWith(prefix)))),
    put: async (key, value) => void counted.set(key, structuredClone(value)),
    delete: async (key) => counted.delete(key),
    setAlarm: async (at) => void (alarm.at = at)
  }
  const gate = createGate(gateStorage, () => photosKept(storage))
  const settings: ServiceSettings = { RELATOS: storage, PORTEIRO: gate }
  /** Each as its owner puts it together: the words, and the pictures while they last. */
  const reports = (): Uint8Array[] =>
    [...entries.keys()]
      .filter((key) => key.startsWith('relato:'))
      .flatMap((key) => {
        const words = alive(key)?.value
        const photos = alive(key.replace('relato:', 'foto:'))?.value ?? new Uint8Array()
        return words ? [new Uint8Array(Buffer.concat([words, photos]))] : []
      })
  return { settings, storage, states, entries, reports, counted, alarm, gate, gateStorage }
}

export async function listen(
  listener: RequestListener
): Promise<{ address: string; server: Server }> {
  const server = createServer(listener)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const place = server.address()
  const port = typeof place === 'object' && place ? place.port : 0
  return { address: `http://127.0.0.1:${port}/relato`, server }
}

/** `seen` holds every header that reached it. */
export async function pretendService(
  settings: ServiceSettings,
  seen: Record<string, unknown>[] = []
): Promise<{ address: string; server: Server }> {
  return listen(async (request, response) => {
    seen.push(request.headers)
    const chunks: Buffer[] = []
    for await (const chunk of request) {
      chunks.push(chunk)
    }
    const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.7' })
    for (const name of ['content-type', 'content-length']) {
      headers.set(name, String(request.headers[name] ?? ''))
    }
    const answer = await receive(
      new Request(`http://service.invalid${request.url}`, {
        method: request.method,
        headers,
        ...(request.method === 'POST' && { body: Buffer.concat(chunks) })
      }),
      settings
    )
    response.writeHead(answer.status, Object.fromEntries(answer.headers))
    response.end(await answer.text())
  })
}
