import type { RequestListener, Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { unpackReport, type SentReport } from '../../../shared/poe2/report/sent-report'
import {
  listen,
  oldPhoto,
  pretendPhoto,
  pretendService,
  pretendStorage
} from './pretend-report-service.test-data'
import { createReportSender, reportAddress } from './report-send'

const REPORT: SentReport = {
  id: '3f0c2b6e-5d0f-4c39-9d5e-0a1b2c3d4e5f',
  text: 'A tela sumiu',
  extras: null,
  photos: []
}
const servers: Server[] = []
const open = async (service: Promise<{ address: string; server: Server }>): Promise<string> => {
  const { address, server } = await service
  servers.push(server)
  return address
}
const answering = (listener: RequestListener): Promise<string> => open(listen(listener))
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

describe('sending a report', () => {
  it('arrives whole, once, with nothing of the PC around it', async () => {
    const { settings, reports } = pretendStorage()
    const seen: Record<string, unknown>[] = []
    const send = createReportSender(await open(pretendService(settings, seen)))
    const whole = {
      ...REPORT,
      extras: 'BUILD\nWitch',
      photos: [oldPhoto(300_000), oldPhoto(500)]
    }
    // Pressed twice, and once more after it arrived.
    expect(await Promise.all([send(whole), send(whole)])).toEqual(['sent', 'sent'])
    expect(await send(whole)).toBe('sent')
    expect(seen).toHaveLength(1)
    expect(unpackReport(reports()[0]!)).toEqual(whole)
    const { host: _host, ...headers } = seen[0]!
    expect(Object.keys(headers).toSorted()).toEqual([
      'accept',
      'accept-encoding',
      'accept-language',
      'cache-control',
      'connection',
      'content-length',
      'content-type',
      'pragma',
      'sec-fetch-mode',
      'user-agent'
    ])
    expect(headers).toMatchObject({ 'user-agent': 'PathOfNewbie', 'accept-language': '*' })
  })

  it('says it is slow, and what had arrived is not kept twice', async () => {
    const { settings, reports } = pretendStorage()
    const service = await open(pretendService(settings))
    let isStuck = true
    const address = await answering(async (request, response) => {
      const chunks: Buffer[] = []
      for await (const chunk of request) {
        chunks.push(chunk)
      }
      const answer = await fetch(service, {
        method: 'POST',
        headers: { 'Content-Type': String(request.headers['content-type']) },
        body: Buffer.concat(chunks)
      })
      if (!isStuck) {
        response.writeHead(answer.status).end(await answer.text())
      }
    })
    const send = createReportSender(address, 300)
    expect(await send(REPORT)).toBe('slow')
    expect(reports()).toHaveLength(1)
    isStuck = false
    expect(await send(REPORT)).toBe('sent')
    expect(reports()).toHaveLength(1)
  })

  it('waits no longer for an answer that began and stopped', async () => {
    const address = await answering((request, response) => {
      request.resume()
      response.writeHead(201).write('{"ok":')
    })
    expect(await createReportSender(address, 300)(REPORT)).toBe('slow')
  })

  it('says there is no internet, and arrives when it is back', async () => {
    const { address, server } = await listen(() => undefined)
    await new Promise((resolve) => server.close(resolve))
    const send = createReportSender(address)
    expect(await send(REPORT)).toBe('offline')
    const { port } = new URL(address)
    const back = await listen((request, response) => {
      request.resume()
      response.writeHead(201).end('{"ok":true}')
    })
    back.server.close()
    await new Promise<void>((resolve) => back.server.close(() => resolve()))
    await new Promise<void>((resolve) => back.server.listen(Number(port), '127.0.0.1', resolve))
    servers.push(back.server)
    expect(await send(REPORT)).toBe('sent')
  })

  it.each<[string, number, string, string]>([
    ['the hour', 429, '{"ok":false,"why":"hour"}', 'hour'],
    ['the day', 503, '{"ok":false,"why":"full"}', 'full'],
    ['a storage with no more for today', 503, '{"ok":false,"why":"later"}', 'full'],
    ["Cloudflare's own page for a plan used up", 429, '<html>error 1027</html>', 'full'],
    ['a refusal', 400, '{"ok":false,"why":"format"}', 'refused'],
    ['a service that broke', 500, 'oops', 'strange'],
    ['the page of a hotel network', 200, '<html>Welcome</html>', 'strange'],
    ['an endless page', 200, `{"ok":true,"a":"${'a'.repeat(200_000)}"}`, 'strange']
  ])('tells %s from a report that arrived', async (_name, status, body, outcome) => {
    const address = await answering((request, response) => {
      request.resume()
      response.writeHead(status).end(body)
    })
    expect(await createReportSender(address)(REPORT)).toBe(outcome)
  })

  it('is still taken by a service that knows only the older form', async () => {
    const seen: (string | undefined)[] = []
    const address = await answering(async (request, response) => {
      const chunks: Buffer[] = []
      for await (const chunk of request) {
        chunks.push(chunk)
      }
      const about = unpackReport(new Uint8Array(Buffer.concat(chunks)))?.about
      seen.push(about?.version ?? undefined)
      response
        .writeHead(about ? 400 : 201)
        .end(about ? '{"ok":false,"why":"format"}' : '{"ok":true}')
    })
    const about = {
      kind: 'idea' as const,
      screen: null,
      version: '0.12.0',
      error: null,
      lock: 'a'.repeat(64)
    }
    expect(await createReportSender(address)({ ...REPORT, about })).toBe('sent')
    expect(seen).toEqual(['0.12.0', undefined])
  })

  it('follows nobody elsewhere', async () => {
    let reached = false
    const elsewhere = await answering((_request, response) => {
      reached = true
      response.end('{"ok":true}')
    })
    const address = await answering((request, response) => {
      request.resume()
      response.writeHead(307, { Location: elsewhere }).end()
    })
    expect(await createReportSender(address)(REPORT)).toBe('offline')
    expect(reached).toBe(false)
  })

  it('does not even try with pictures over the limit', async () => {
    const address = await answering(() => expect.unreachable())
    const send = createReportSender(address)
    expect(
      await send({ ...REPORT, photos: [pretendPhoto(7_000_000), pretendPhoto(6_000_000)] })
    ).toBe('big')
  })
})

it('has an address only when our file gives a safe one', () => {
  const real = 'https://reports.invalid/relato'
  expect(reportAddress(true, {}, real)).toBe(real)
  for (const wrong of [
    '',
    'http://reports.invalid/',
    'https://me:key@reports.invalid/',
    'x',
    'file:///c'
  ]) {
    expect(reportAddress(true, {}, wrong)).toBeNull()
  }
  const pretend = { POE2_PRETEND_REPORTS: 'http://127.0.0.1:9000/relato' }
  expect(reportAddress(true, pretend, real)).toBe(real)
  expect(reportAddress(false, pretend, '')).toBe(pretend.POE2_PRETEND_REPORTS)
  expect(reportAddress(false, { POE2_PRETEND_REPORTS: 'http://a.invalid/' }, real)).toBeNull()
  expect(reportAddress(false, { ORCA_BACKGROUND_LAUNCH: '1' }, real)).toBeNull()
})

it('has the address of our service, which no test and no hidden copy is ever given', () => {
  expect(reportAddress(true, {})).toMatch(/^https:\/\/[\w.-]+\.workers\.dev\/relato$/)
  expect(reportAddress(false, process.env)).toBeNull()
})

it('turns on with only the address of our file filled in, and stays off while it is empty', async () => {
  const filled = async (address: string): Promise<string | null> => {
    vi.resetModules()
    vi.doMock('../../../shared/poe2/report/send-address.json', () => ({ default: { address } }))
    const fresh = await import('./report-send')
    return fresh.reportAddress(true, {})
  }
  expect(await filled('')).toBeNull()
  expect(await filled('https://relatos.example/enviar')).toBe('https://relatos.example/enviar')
  vi.doUnmock('../../../shared/poe2/report/send-address.json')
})
