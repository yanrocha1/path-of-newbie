import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Ping } from '../../../shared/poe2/count/ping'
import { createCountDesk, type CountOutside } from './count-desk'
import { POE2_COUNT_FILE, readCountMemory, type CountMemory } from './count-memory'

const MINUTE = 60_000
const ID = '3f0c2f6e-6d0a-4c56-9a3e-0b1f6f1f2a10'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function open(kept: Partial<CountMemory>, answer: () => number | null = () => 15) {
  const sent: { at: number; ping: Ping; signal: AbortSignal }[] = []
  const saved: CountMemory[] = []
  const start = Date.now()
  const outside: CountOutside = {
    version: '0.5.0',
    send: async (ping, signal) => {
      sent.push({ at: (Date.now() - start) / MINUTE, ping, signal })
      return answer()
    },
    remember: async () => ({ on: true, told: 'closed', id: null, ...kept }),
    save: async (memory) => void saved.push(memory),
    changed: () => {}
  }
  return { sent, saved, outside }
}
const pass = (minutes: number): Promise<unknown> => vi.advanceTimersByTimeAsync(minutes * MINUTE)

it('sends nothing before the person was told', async () => {
  const { sent, saved, outside } = open({ told: 'no' })
  const desk = createCountDesk(outside)
  await pass(600)
  expect([sent, saved]).toEqual([[], []])
  await desk.shown()
  await pass(1)
  expect(sent).toHaveLength(1)
  expect(saved.at(-1)?.id).toBe(sent[0]?.ping.id)
})

it('turned off, stops what was leaving, erases the number, and draws another one later', async () => {
  const { sent, saved, outside } = open({ id: ID })
  const send = outside.send!
  const desk = createCountDesk({
    ...outside,
    send: (ping, signal) => {
      void send(ping, signal)
      return new Promise(() => {})
    }
  })
  await pass(1)
  expect(sent[0]?.ping).toEqual({ id: ID, version: '0.5.0' })
  const off = desk.setOn(false)
  expect(sent[0]?.signal.aborted).toBe(true)
  await off
  expect(saved.at(-1)).toEqual({ on: false, told: 'closed', id: null })
  await pass(600)
  expect(sent).toHaveLength(1)
  await desk.setOn(true)
  await pass(1)
  expect(sent).toHaveLength(2)
  expect(sent[1]?.ping.id).not.toBe(ID)
})

it('stays off when it was turned off before the app had read the choice', async () => {
  const { sent, outside } = open({ id: ID })
  const desk = createCountDesk(outside)
  await desk.setOn(false)
  await pass(600)
  expect([sent, (await desk.get()).on]).toEqual([[], false])
})

it('comes every 15 minutes, slower when asked, and never in a burst when it fails', async () => {
  const good = open({ id: ID })
  createCountDesk(good.outside)
  await pass(46)
  expect(good.sent.map(({ at }) => at)).toEqual([0.5, 15.5, 30.5, 45.5])

  const calm = open({ id: ID }, () => 60)
  createCountDesk(calm.outside)
  await pass(121)
  expect(calm.sent.map(({ at }) => at)).toEqual([0.5, 60.5, 120.5])

  const broken = open({ id: ID }, () => null)
  createCountDesk(broken.outside)
  await pass(230)
  expect(broken.sent.map(({ at }) => at)).toEqual([0.5, 15.5, 45.5, 105.5, 165.5, 225.5])
})

it('sends nothing with a number it could not keep, or in a copy that does not count', async () => {
  const full = open({})
  createCountDesk({ ...full.outside, save: vi.fn().mockRejectedValue(new Error('full')) })
  await pass(100)
  expect(full.sent).toEqual([])
  const copy = open({ told: 'no' })
  const desk = createCountDesk({ ...copy.outside, send: null })
  await desk.shown()
  expect([copy.saved, await desk.get()]).toEqual([[], { isHere: false, on: true, notice: false }])
})

it('takes a damaged choice as off, and only a missing one as new', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'poe2-count-'))
  try {
    expect(await readCountMemory(folder)).toEqual({ on: true, told: 'no', id: null })
    for (const damaged of ['', '{"on":', 'null', '{"on":"yes"}']) {
      await writeFile(path.join(folder, POE2_COUNT_FILE), damaged)
      expect((await readCountMemory(folder)).on, damaged).toBe(false)
    }
    expect(await readFile(path.join(folder, POE2_COUNT_FILE), 'utf8')).toBe('{"on":"yes"}')
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})
