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

it('is never of another character', async () => {
  const { files, bonuses, play } = pretend()
  await bonuses.keep(FOUND)
  play('bia', 'second')
  expect(await bonuses.carry()).toBe(false)
  expect(files.has('second')).toBe(false)
})
