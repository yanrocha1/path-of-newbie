import { afterEach, expect, it, vi } from 'vitest'
import { FileLook, FOLLOW_PACE } from './file-look'
import { PatientReader } from './pob-file-stamp'

const disk = vi.hoisted(() => ({ answers: true }))
vi.mock('node:fs/promises', async (actual) => ({
  ...(await actual<object>()),
  lstat: () =>
    disk.answers
      ? Promise.resolve({ mtimeNs: 1n, ctimeNs: 1n, size: 1n, ino: 1n })
      : new Promise(() => undefined)
}))
afterEach(() => void (disk.answers = true))

it('a disk that never answers a look holds back no other request, and is given up', async () => {
  disk.answers = false
  const pace = { ...FOLLOW_PACE, settle: 5, gone: 10, away: 20, answer: 60 }
  const said: string[] = []
  let turns = 0
  let place: string | null = process.platform === 'win32' ? 'C:/a.xml' : '/a.xml'
  const looking = new FileLook({
    pace,
    disk: new PatientReader({ look: pace.answer, read: 60 }),
    place: () => place,
    inTurn: async (task) => {
      turns += 1
      await task()
    },
    read: async () => undefined,
    say: (trouble) => void said.push(trouble),
    hasTrouble: () => said.length > 0
  })
  looking.wake(0)
  await new Promise((done) => setTimeout(done, 30))
  // Still waiting for the disk, and in nobody's turn.
  expect(turns).toBe(0)
  await vi.waitFor(() => expect(said).toContain('unreadable'))
  place = null
  looking.wake(0)
})
