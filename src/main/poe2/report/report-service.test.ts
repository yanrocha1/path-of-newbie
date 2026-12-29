import { describe, expect, it } from 'vitest'
import { createGate, homeOf } from '../../../../relatos/porteiro'
import { receive } from '../../../../relatos/receber'
import { lockOf, STATUS_TYPE } from '../../../shared/poe2/report/report-status'
import {
  packReport,
  isPhoto,
  SENT_REPORT_LIMITS,
  SENT_REPORT_TYPE,
  unpackReport
} from '../../../shared/poe2/report/sent-report'
import { pretendPhoto, pretendStorage } from './pretend-report-service.test-data'

const NOW = Date.parse('2026-12-27T12:10:00Z')
const HOUR = 3_600_000
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const padded = (start: number[], end: number[], size = 64): Uint8Array =>
  new Uint8Array([...start, ...Array<number>(size - start.length - end.length).fill(7), ...end])
const PNG = padded(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]
)
const JPG = pretendPhoto()
const report = (n: number, photos: Uint8Array[] = []) =>
  packReport({ id: id(n), text: 'A tela sumiu', extras: null, photos })

function service(limits: Record<string, string> = {}, start = NOW) {
  const clock = { now: start }
  const kept = pretendStorage(() => clock.now)
  const post = async (
    body: Uint8Array<ArrayBuffer>,
    { ip = '203.0.113.7', ...headers }: Record<string, string> = {}
  ): Promise<string> => {
    const request = new Request('https://service.invalid/relato', {
      method: 'POST',
      headers: {
        'Content-Type': SENT_REPORT_TYPE,
        'Content-Length': String(body.byteLength),
        'CF-Connecting-IP': ip,
        ...headers
      },
      body
    })
    const answer = await receive(request, { ...kept.settings, ...limits }, clock.now)
    const { ok, why } = await answer.json()
    return ok ? `${answer.status}` : `${answer.status} ${why}`
  }
  return { ...kept, clock, post }
}

/** The same head as the app writes, with one thing wrong. */
function forged(change: Record<string, unknown>, tail: Uint8Array = JPG): Uint8Array<ArrayBuffer> {
  const good = { v: 1, id: id(1), text: 'a', extras: null, photos: [tail.byteLength] }
  const head = new TextEncoder().encode(JSON.stringify({ ...good, ...change }))
  const packed = new Uint8Array(4 + head.byteLength + tail.byteLength)
  new DataView(packed.buffer).setUint32(0, head.byteLength)
  packed.set(head, 4)
  packed.set(tail, 4 + head.byteLength)
  return packed
}

describe('the service that takes the reports', () => {
  it('keeps a report whole for 90 days', async () => {
    const { post, reports, clock } = service()
    expect(await post(report(1, [JPG, pretendPhoto(900), JPG]))).toBe('201')
    expect(unpackReport(reports()[0]!)).toEqual({
      id: id(1),
      text: 'A tela sumiu',
      extras: null,
      photos: [JPG, pretendPhoto(900), JPG]
    })
    clock.now += 89 * 24 * HOUR
    expect(await post(report(1))).toBe('200')
    clock.now += 2 * 24 * HOUR
    expect(await post(report(1))).toBe('201')
  })

  it('says yes to a repeated number and keeps the first, even with every limit reached', async () => {
    const { post, reports } = service({ POR_HORA: '1', POR_DIA: '1' })
    expect(await post(report(1, [JPG]))).toBe('201')
    expect(await post(report(1))).toBe('200')
    expect(reports()).toHaveLength(1)
    expect(unpackReport(reports()[0]!)?.photos).toHaveLength(1)
  })

  it('has no way to give a report back', async () => {
    const { settings, post } = service()
    await post(report(1))
    for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS', 'PATCH']) {
      for (const place of ['relato', `relato/${id(1)}`, '', 'relatos', `relato:${id(1)}`]) {
        const answer = await receive(
          new Request(`https://service.invalid/${place}`, { method }),
          settings,
          NOW
        )
        expect([404, 405]).toContain(answer.status)
        expect(await answer.text()).not.toContain('A tela sumiu')
        expect(answer.headers.get('Access-Control-Allow-Origin')).toBeNull()
      }
    }
  })

  it.each<[string, Uint8Array<ArrayBuffer>]>([
    ['words', new Uint8Array(new TextEncoder().encode('{"text":"oi"}'))],
    ['a number that is not one', forged({ id: '../../x' })],
    ['a field too many', forged({ path: 'x' })],
    ['a text of only spaces', forged({ text: '  \n' })],
    ['a text that is not text', forged({ text: { a: 1 } })],
    ['another version', forged({ v: 2 })],
    ['four pictures', forged({ photos: [16, 16, 16, 16] })],
    ['a picture longer than what came', forged({ photos: [65] })],
    ['something left after the picture', forged({ photos: [63] })],
    ['a page called a picture', forged({}, new TextEncoder().encode('<html>'.repeat(10)))],
    ['a picture the app never sends', forged({}, PNG)],
    [
      'a page with the ends of a picture',
      forged({}, padded([0xff, 0xd8, 0xff, 0xe0], [0xff, 0xd9]))
    ],
    ['a picture that opens into a huge one', forged({}, pretendPhoto(64, 65_000, 65_000))],
    [
      'a program between two ends of a picture',
      forged({ photos: [68] }, new Uint8Array([...JPG, 0x4d, 0x5a, 0xff, 0xd9]))
    ],
    ['a program behind a picture', forged({ photos: [66] }, new Uint8Array([...JPG, 0x4d, 0x5a]))]
  ])('refuses %s', async (_name, body) => {
    const { post, entries } = service()
    expect(await post(body)).toBe('400 format')
    expect(entries.size).toBe(0)
  })

  it('refuses what a page of a browser can send, and what is too large or does not say its size', async () => {
    const { post, entries } = service()
    expect(await post(report(1), { 'Content-Type': 'text/plain' })).toBe('415 how')
    expect(await post(report(1), { 'Content-Length': '' })).toBe('411 size')
    const most = String(SENT_REPORT_LIMITS.bytes + 1)
    expect(await post(report(1), { 'Content-Length': most })).toBe('413 size')
    // The size it told was a lie.
    const huge = new Uint8Array(SENT_REPORT_LIMITS.bytes + 1)
    expect(await post(huge, { 'Content-Length': '10' })).toBe('413 size')
    expect(entries.size).toBe(0)
  })

  it.each([10, SENT_REPORT_LIMITS.bytes])(
    'stops reading a body that never ends and told %i bytes',
    async (told) => {
      const { settings, entries } = service()
      const piece = new Uint8Array(1024 * 1024)
      let given = 0
      const endless = new ReadableStream<Uint8Array>({
        pull(stream) {
          given += piece.byteLength
          // Where a service that reads on would be out of memory.
          if (given > 5 * SENT_REPORT_LIMITS.bytes) {
            stream.error(new Error('still reading'))
          } else {
            stream.enqueue(piece)
          }
        }
      })
      const request = new Request('https://service.invalid/relato', {
        method: 'POST',
        headers: { 'Content-Type': SENT_REPORT_TYPE, 'Content-Length': String(told) },
        body: endless,
        duplex: 'half'
      } as RequestInit)
      const answer = await receive(request, settings, NOW)
      expect(answer.status).toBe(413)
      expect(given).toBeLessThanOrEqual(told + 3 * piece.byteLength)
      expect(entries.size).toBe(0)
    }
  )

  it('takes so many an hour from one home, and never writes its address', async () => {
    const { post, entries, counted, alarm, gate, clock } = service({ POR_HORA: '2' })
    expect(await post(report(1))).toBe('201')
    expect(await post(report(2))).toBe('201')
    expect(await post(report(3))).toBe('429 hour')
    expect(await post(report(3), { ip: '198.51.100.9' })).toBe('201')
    const written = JSON.stringify([
      ...counted,
      ...[...entries].map(([key, { value, metadata }]) => [
        key,
        metadata,
        new TextDecoder().decode(value)
      ])
    ])
    expect(written).toContain('"homes"')
    expect(written).not.toMatch(/203\.0\.113|198\.51\.100/)
    // The marks and their secret go with the hour, even if nobody comes again.
    expect(alarm.at).toBe(Date.parse('2026-12-27T13:00:00Z'))
    clock.now += HOUR
    await gate.tidy(clock.now)
    expect([...counted.keys()]).toEqual([`dia:${Math.floor(NOW / HOUR / 24)}`])
    expect(await post(report(4))).toBe('201')
    clock.now += 91 * 24 * HOUR
    await gate.tidy(clock.now)
    expect(counted.size).toBe(0)
  })

  it('holds every limit against many that arrive at the same instant', async () => {
    const together = async (limits: Record<string, string>, from: (n: number) => string) => {
      const { post, reports } = service({ POR_HORA: '1000', POR_DIA: '1000', ...limits })
      const answers = await Promise.all(
        Array.from({ length: 30 }, (_, n) =>
          post(report(n, [pretendPhoto(300_000)]), { ip: from(n) })
        )
      )
      return [answers.filter((answer) => answer === '201').length, reports().length]
    }
    const oneHome = (): string => '203.0.113.7'
    const manyHomes = (n: number): string => `203.0.113.${n}`
    expect(await together({ POR_HORA: '2' }, oneHome)).toEqual([2, 2])
    expect(await together({ POR_DIA: '4' }, manyHomes)).toEqual([4, 4])
    expect(await together({ MB_POR_DIA: '1' }, manyHomes)).toEqual([3, 3])
    expect(await together({ MB_AO_TODO: '1' }, manyHomes)).toEqual([3, 3])
  })

  it('still knows what it counted after Cloudflare puts it to sleep', async () => {
    const { post, settings, gateStorage } = service({ POR_HORA: '1' })
    expect(await post(report(1))).toBe('201')
    settings.PORTEIRO = createGate(gateStorage)
    expect(await post(report(2))).toBe('429 hour')
    expect(await post(report(1))).toBe('200')
  })

  it('takes so many a day and so many bytes, a day and in all', async () => {
    const byCount = service({ POR_DIA: '3' })
    for (const n of [1, 2, 3]) {
      expect(await byCount.post(report(n))).toBe('201')
    }
    expect(await byCount.post(report(4))).toBe('503 full')
    byCount.clock.now += 24 * HOUR
    expect(await byCount.post(report(4))).toBe('201')

    const large = report(1, [pretendPhoto(700_000)])
    const other = report(2, [pretendPhoto(700_000)])
    const byDay = service({ MB_POR_DIA: '1' })
    expect(await byDay.post(large)).toBe('201')
    expect(await byDay.post(other)).toBe('503 full')
    byDay.clock.now += 24 * HOUR
    expect(await byDay.post(other)).toBe('201')
    const inAll = service({ MB_AO_TODO: '1' })
    expect(await inAll.post(large)).toBe('201')
    inAll.clock.now += 24 * HOUR
    expect(await inAll.post(other)).toBe('503 full')
  })

  it('answers without details when the storage fails', async () => {
    const { settings, storage, reports } = service({ POR_DIA: '1' })
    const { put } = storage
    storage.put = () => Promise.reject(new Error('KV daily limit of account 123'))
    const body = report(1)
    const request = new Request('https://service.invalid/relato', {
      method: 'POST',
      headers: { 'Content-Type': SENT_REPORT_TYPE, 'Content-Length': String(body.byteLength) },
      body
    })
    const answer = await receive(request, settings, NOW)
    expect([answer.status, await answer.text()]).toEqual([503, '{"ok":false,"why":"later"}'])
    // It took no room, and its number is still free.
    storage.put = put
    const again = new Request(request.url, { method: 'POST', headers: request.headers, body })
    expect((await receive(again, { ...settings, POR_DIA: '1' }, NOW)).status).toBe(201)
    expect(reports()).toHaveLength(1)
  })
})

const SECRET = 'a1'.repeat(32)
const followed = async (n: number, secret = SECRET) =>
  packReport({
    id: id(n),
    text: 'A tela sumiu',
    extras: null,
    photos: [],
    about: {
      kind: 'broken',
      screen: 'tree',
      version: '0.12.0',
      error: 'Falhou',
      lock: await lockOf(secret)
    }
  })

describe('what became of a report', () => {
  function asking(limits: Record<string, string> = {}) {
    const kept = service(limits)
    const ask = async (
      asks: unknown,
      { ip = '203.0.113.7', type = STATUS_TYPE, method = 'POST' } = {}
    ): Promise<string> => {
      const body = JSON.stringify({ v: 1, asks })
      const request = new Request('https://service.invalid/situacao', {
        method,
        headers: {
          'Content-Type': type,
          'Content-Length': String(new TextEncoder().encode(body).byteLength),
          'CF-Connecting-IP': ip
        },
        ...(method === 'POST' && { body })
      })
      const answer = await receive(request, { ...kept.settings, ...limits }, kept.clock.now)
      return `${answer.status} ${await answer.text()}`
    }
    return { ...kept, ask }
  }
  const NOBODY = '200 {"ok":true,"reports":[null]}'

  it('is told only to the number with its secret, and every other question hears the same', async () => {
    const { ask, post, states, gate } = asking()
    await post(await followed(1))
    await post(report(2))
    states.set(id(1), '{"seen":true,"fixed":"0.12.1","answer":"Era o mapa"}')
    states.set(id(2), '{"seen":true,"fixed":null,"answer":"de um app antigo"}')
    // Counted and not stored yet: it is not here.
    await gate.enter({
      id: id(3),
      bytes: 1,
      address: '198.51.100.1',
      now: NOW,
      limits: { ofHour: 9, ofDay: 9, bytesOfDay: 1e6, bytes: 1e6 },
      lock: await lockOf(SECRET)
    })
    expect(await ask([{ id: id(1), secret: SECRET }])).toBe(
      '200 {"ok":true,"reports":[{"seen":true,"fixed":"0.12.1","answer":"Era o mapa"}]}'
    )
    expect(await ask([{ id: id(1), secret: 'b2'.repeat(32) }])).toBe(NOBODY)
    expect(await ask([{ id: id(1), secret: await lockOf(SECRET) }])).toBe(NOBODY)
    for (const n of [2, 3, 4]) {
      expect(await ask([{ id: id(n), secret: SECRET }])).toBe(NOBODY)
    }
  })

  it('says it arrived until the owner writes, and nothing after 90 days', async () => {
    const { ask, post, clock, states } = asking()
    await post(await followed(1))
    const mine = [{ id: id(1), secret: SECRET }]
    const arrived = '200 {"ok":true,"reports":[{"seen":false,"fixed":null,"answer":null}]}'
    expect(await ask(mine)).toBe(arrived)
    states.set(id(1), '{"seen":"yes","fixed":"<b>","answer":7}')
    expect(await ask(mine)).toBe(arrived)
    clock.now += 92 * 24 * HOUR
    expect(await ask(mine)).toBe(NOBODY)
  })

  it('keeps no secret, only its print, and never next to the report’s label', async () => {
    const { post, counted, entries } = asking()
    await post(await followed(1))
    const [stored] = [...entries.values()]
    expect(JSON.stringify([...counted])).toContain(await lockOf(SECRET))
    expect(JSON.stringify([...counted]) + new TextDecoder().decode(stored!.value)).not.toContain(
      SECRET
    )
    expect(stored!.metadata).toEqual({
      at: NOW,
      bytes: stored!.value.byteLength,
      kind: 'broken',
      screen: 'tree',
      version: '0.12.0',
      error: 'Falhou'
    })
  })

  it('takes no other kind of question, and so many an hour from one home', async () => {
    const { ask } = asking({ PERGUNTAS_POR_HORA: '2' })
    const one = { id: id(1), secret: SECRET }
    expect(await ask([one], { method: 'GET' })).toMatch(/^405/)
    expect(await ask([one], { type: 'application/json' })).toMatch(/^415/)
    for (const wrong of [
      [],
      {},
      [{ id: id(1) }],
      [{ ...one, secret: 'x' }],
      [{ ...one, more: 1 }],
      Array.from({ length: 31 }, () => one)
    ]) {
      expect(await ask(wrong)).toMatch(/^400/)
    }
    expect(await ask([{ ...one, id: 'a'.repeat(9000) }])).toMatch(/^413/)
    expect(await ask([one])).toBe(NOBODY)
    expect(await ask([one])).toBe(NOBODY)
    expect(await ask([one])).toBe('429 {"ok":false,"why":"hour"}')
    expect(await ask([one], { ip: '198.51.100.9' })).toBe(NOBODY)
  })

  it('takes a new report whose label is exactly what the app writes', async () => {
    const { post } = asking()
    const label = { kind: 'idea', screen: 'tree', version: '0.12.0', error: null, lock: SECRET }
    const with2 = (about: unknown) => forged({ v: 2, about })
    expect(await post(with2(label))).toBe('201')
    for (const wrong of [
      null,
      { ...label, kind: 'other' },
      { ...label, screen: 'a\nb' },
      { ...label, version: '' },
      { ...label, error: 'a\nb' },
      { ...label, error: 'a'.repeat(121) },
      { ...label, lock: 'x' },
      { ...label, email: 'a' }
    ]) {
      expect(await post(with2(wrong))).toBe('400 format')
    }
  })
})

/** Written by the app 0.11, byte by byte: it is on people's computers and must be taken forever. */
it('takes what the apps from 0.9 to 0.11 send', async () => {
  const head = `{"v":1,"id":"${id(1)}","text":"A tela sumiu","extras":null,"photos":[64]}`
  const old = new Uint8Array([0, 0, 0, head.length, ...new TextEncoder().encode(head), ...JPG])
  const { post, reports } = service()
  expect(await post(old)).toBe('201')
  expect(await post(old)).toBe('200')
  expect(reports()[0]).toEqual(old)
})

it('knows one home by the first half of the new addresses', () => {
  const homes = ['2001:db8:1:2:3:4:5:6', '2001:0db8:0001:0002::9', '2001:DB8:1:2::'].map(homeOf)
  expect(new Set(homes)).toEqual(new Set(['2001:db8:1:2']))
  expect(homeOf('2001:db8::1')).toBe('2001:db8:0:0')
  expect(homeOf('203.0.113.7')).toBe('203.0.113.7')
})

it('knows a picture by what it holds, however it is cut', () => {
  expect(isPhoto(JPG)).toBe(true)
  for (let length = 0; length < JPG.length; length++) {
    expect(isPhoto(JPG.subarray(0, length))).toBe(false)
  }
})
