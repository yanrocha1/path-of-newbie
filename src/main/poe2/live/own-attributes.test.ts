import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { isSaidAttributes, ownAttributes } from './own-attributes'
import type { PassivePoint, PassivePoints } from './passive-points'

const points = {
  byId: new Map([1, 2, 3].map((id) => [id, { id, isAttribute: id !== 3 } as PassivePoint]))
} as unknown as PassivePoints
const FIXED = { str: 20, dex: 60, int: 40 }

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-said-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('keeps what the person read as a difference, for each character, also after a restart', async () => {
  await ownAttributes(folder).say(
    'ana',
    { str: 45, dex: 60, int: 41 },
    { fixed: FIXED, taken: [1, 3], points }
  )
  const again = ownAttributes(folder)
  expect(await again.of('ana', [1, 3], points)).toEqual({
    beyond: { str: 25, dex: 0, int: 1 },
    counted: [1]
  })
  // A point taken later is one more to place; one given back leaves nobody knowing what is left.
  expect((await again.of('ana', [1, 2, 3], points))?.counted).toEqual([1])
  expect(await again.of('ana', [3], points)).toBeNull()
  expect(await again.of('bia', [1, 3], points)).toBeNull()
  await again.say('ana', null, { fixed: FIXED, taken: [1, 3], points })
  expect(await again.of('ana', [1, 3], points)).toBeNull()
})

it('leaves no file behind once forgotten', async () => {
  const kept = ownAttributes(folder)
  await kept.say('ana', { str: 45, dex: 60, int: 41 }, { fixed: FIXED, taken: [1], points })
  await kept.forget()
  expect(await readdir(folder)).toEqual([])
})

it.each([
  null,
  [],
  { str: 1, dex: 2 },
  { str: -1, dex: 2, int: 3 },
  { str: 1.5, dex: 2, int: 3 },
  { str: '9', dex: 2, int: 3 },
  { str: 9999, dex: 2, int: 3 }
])('takes only three whole numbers of a character: %j', (raw) =>
  expect(isSaidAttributes(raw)).toBe(false)
)
