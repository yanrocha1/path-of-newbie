import { expect, it } from 'vitest'
import { NO_MARKS } from '../../../shared/poe2/leveling'
import type { Matched } from '../../../shared/poe2/leveling/match-game'
import { pileOf } from '../live/piece-piles'
import type { MarksFile } from './marks-by-person'
import { matchedBonuses } from './matched-bonuses'

const FOUND: Matched = {
  bonuses: { 'a3-fogo': true, 'a4-tat-frio': 'cold' },
  fits: ['fire', 'cold'],
  unfit: []
}

function pretend() {
  const files = new Map<string, MarksFile>()
  let playing = { character: 'ana', build: 'first' }
  const bonuses = matchedBonuses({
    marks: {
      read: async (folder) => files.get(folder) ?? null,
      change: async (folder, alter) => {
        const next = await alter(files.get(folder) ?? null)
        files.set(folder, next)
        return next
      }
    },
    folderOf: (build) => build,
    played: async () =>
      ({
        who: { is: 'build', character: { id: playing.character } },
        kept: { id: playing.build }
      }) as never,
    state: () => ({ character: { level: 80 } }) as never,
    builds: async () => [{ id: 'first' }, { id: 'second' }]
  })
  return {
    files,
    bonuses,
    play: (character: string, build: string) => void (playing = { character, build })
  }
}

it('is told once for the character: another build of theirs takes it along', async () => {
  const { files, bonuses, play } = pretend()
  expect(await bonuses.keep(FOUND)).toBe(true)
  files.set('second', { ...NO_MARKS, steps: { g1: true, 'bonus/a3-fogo': false } })
  play('ana', 'second')
  expect(await bonuses.carry()).toBe(true)
  const second = files.get('second')!
  expect(second).toMatchObject({
    whose: pileOf('ana'),
    options: { 'bonus/a4-tat-frio': 'cold' },
    matched: ['fire', 'cold']
  })
  // What they marked in this build stays.
  expect(second.steps).toMatchObject({
    g1: true,
    'bonus/a3-fogo': false,
    'bonus/a4-tat-frio': true
  })
  expect(await bonuses.carry()).toBe(false)
})

it('has the newest answer in every build of theirs, whichever one they played', async () => {
  const { files, bonuses, play } = pretend()
  await bonuses.keep(FOUND)
  play('ana', 'second')
  await bonuses.carry()
  await bonuses.keep({ ...FOUND, bonuses: { 'fim-spirit': true }, fits: ['spirit'] })
  expect(files.get('first')).toMatchObject({
    steps: { 'bonus/a3-fogo': true, 'bonus/fim-spirit': true },
    matched: ['fire', 'cold', 'spirit']
  })
  play('ana', 'first')
  expect(await bonuses.carry()).toBe(false)
  // One that could not be written then takes the newest when it is played.
  const old = files.get('first')!
  files.set('first', { ...old, steps: { 'bonus/a3-fogo': false }, matchedAt: { level: 70, at: 1 } })
  expect(await bonuses.carry()).toBe(true)
  expect(files.get('first')!.steps).toMatchObject({
    'bonus/a3-fogo': true,
    'bonus/fim-spirit': true
  })
})

it('knows what they marked by hand in any build, and the one in play first', async () => {
  const { files, bonuses, play } = pretend()
  const whose = pileOf('ana')
  const steps = { 'bonus/a3-fogo': true, 'bonus/a1-frio': true }
  files.set('second', { ...NO_MARKS, whose, steps })
  files.set('first', { ...NO_MARKS, whose, steps: { 'bonus/a1-frio': false } })
  play('ana', 'first')
  expect((await bonuses.said()).byHand).toEqual({ 'a3-fogo': true, 'a1-frio': false })
  await bonuses.keep(FOUND)
  expect((await bonuses.said()).byMatch).toEqual({ 'a3-fogo': true, 'a4-tat-frio': 'cold' })
})

it('is never of another character', async () => {
  const { files, bonuses, play } = pretend()
  await bonuses.keep(FOUND)
  play('bia', 'second')
  expect(await bonuses.carry()).toBe(false)
  expect(files.has('second')).toBe(false)
})
