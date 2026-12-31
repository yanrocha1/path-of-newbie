import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  forgetFollowed,
  POE2_FOLLOW_FILE,
  readFollow,
  saveChoice,
  saveFollow,
  type KeptFollow
} from './follow-file'

const KEPT: KeptFollow = { on: true, followed: null, left: { of: 'a', why: 'place' }, rested: null }
let folder: string

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-follow-file-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('many savings at once: none fails, and the last one stays', async () => {
  const savings = Array.from({ length: 20 }, (_, at) =>
    saveFollow(folder, { ...KEPT, left: { of: `build ${at}`, why: 'place' } })
  )
  await Promise.all(savings)
  expect((await readFollow(folder)).left?.of).toBe('build 19')
  expect(await readdir(folder)).toEqual([POE2_FOLLOW_FILE])
})

it('the choice and the build taken out at once: neither undoes the other', async () => {
  await saveFollow(folder, KEPT)
  await Promise.all([saveChoice(folder, false), forgetFollowed(folder)])
  expect(await readFollow(folder)).toEqual({ on: false, followed: null, left: null, rested: null })
  await saveFollow(folder, KEPT)
  await Promise.all([forgetFollowed(folder), saveChoice(folder, false)])
  expect(await readFollow(folder)).toEqual({ on: false, followed: null, left: null, rested: null })
})
