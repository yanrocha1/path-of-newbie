import type * as Files from 'node:fs/promises'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

/** The memory is refused for as long as this says, as Windows does while a backup reads it. */
const held = vi.hoisted(() => ({ is: false }))
vi.mock('node:fs/promises', async (load) => {
  const real = await load<typeof Files>()
  const readFile = async (...all: Parameters<typeof real.readFile>) => {
    if (held.is && String(all[0]).endsWith('poe2-live.json')) {
      throw Object.assign(new Error('held'), { code: 'EBUSY' })
    }
    return real.readFile(...all)
  }
  return { ...real, readFile }
})

let folder: string
let log: string
const desks: LiveDesk[] = []
const make = (): LiveDesk => {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
  desks.push(desk)
  return desk
}
beforeEach(async () => {
  held.is = false
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-live-held-'))
  await mkdir(path.join(folder, 'logs'))
  log = path.join(folder, 'logs', 'Client.txt')
})
afterEach(async () => {
  held.is = false
  await Promise.all(desks.splice(0).map((desk) => desk.setOn(false)))
  await rm(folder, { recursive: true, force: true })
})

it('waits for a memory another program holds, instead of forgetting what the person said', async () => {
  await writeFile(log, pretendLog().opened().level('Ana', 'Witch', 2).take('w1').text())
  const first = make()
  await first.start()
  await first.look(true)
  await first.setAi(false)
  await first.mark({ of: first.state().characters[0]!.id, taken: true, points: [102], counted: [] })
  expect(first.state().character?.taken).toEqual([101, 102])
  const kept = await readFile(path.join(folder, 'poe2-live.json'), 'utf8')

  held.is = true
  const again = make()
  const started = again.start()
  await again.look(true)
  held.is = false
  expect(await readFile(path.join(folder, 'poe2-live.json'), 'utf8')).toBe(kept)
  await started
  await again.look(true)
  expect(again.state().character?.taken).toEqual([101, 102])
  expect(again.state().ai).toBe('off')
}, 30_000)

it('writes over nothing when the person turns it on while another program holds the memory', async () => {
  await writeFile(log, pretendLog().opened().level('Ana', 'Witch', 2).take('w1').text())
  const first = make()
  await first.start()
  await first.look(true)
  await first.setAi(false)
  await first.mark({ of: first.state().characters[0]!.id, taken: true, points: [102], counted: [] })
  const kept = await readFile(path.join(folder, 'poe2-live.json'), 'utf8')

  held.is = true
  const again = make()
  const started = again.start()
  // The screen says that it is off, and they press the button.
  await again.setOn(true)
  held.is = false
  expect(await readFile(path.join(folder, 'poe2-live.json'), 'utf8')).toBe(kept)
  await started
  await again.look(true)
  expect(again.state().character?.taken).toEqual([101, 102])
  expect(again.state().ai).toBe('off')
}, 30_000)
