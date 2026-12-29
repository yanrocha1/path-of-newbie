import { expect, it } from 'vitest'
import { saidOf, standingOf } from './improve-state'

const OF_THEIRS = {
  head: { name: 'Dusk Branch', base: null, kind: null, rarity: 'rare', unusable: false }
} as const
const GAIN = {
  lines: ['+96 to maximum Life'],
  instead: null,
  better: false,
  gain: { is: 'number', what: ['life'], minion: false, by: 96, short: null }
} as const
const ALL_KNOWN = {
  character: 'of-the-build',
  hasOwn: true,
  named: 10,
  missing: 0,
  said: [],
  otherSet: false
} as const

it('says the pieces are up to date only with all of them known, on the character of the build', () => {
  expect(standingOf(ALL_KNOWN)).toBe('up-to-date')
  expect(standingOf({ ...ALL_KNOWN, missing: 9 })).toBe('missing')
  expect(standingOf({ ...ALL_KNOWN, character: 'other' })).toBe('other-character')
  expect(standingOf({ ...ALL_KNOWN, character: 'unsure' })).toBe('who')
  expect(standingOf({ ...ALL_KNOWN, named: 0 })).toBe('no-goal')
  expect(standingOf({ ...ALL_KNOWN, otherSet: true })).toBe('other-set')
})

it('asks for a change only when a gain was measured, and never takes silence for an answer', () => {
  const wishes = { own: OF_THEIRS, wishes: [] }
  expect(saidOf({ ...wishes, status: 'good' })).toBe('good')
  expect(saidOf({ ...wishes, status: 'wishes' })).toBe('good')
  expect(standingOf({ ...ALL_KNOWN, said: ['good', 'costs'] })).toBe('no-gain')
  expect(standingOf({ ...ALL_KNOWN, said: ['unknown', 'unknown'] })).toBe('failed')
  expect(standingOf({ ...ALL_KNOWN, said: ['good', 'unknown'] })).toBe('not-all')
  expect(standingOf({ ...ALL_KNOWN, said: ['reading', 'good'] })).toBe('reading')
  expect(standingOf({ ...ALL_KNOWN, missing: 2, said: ['reading', 'gain'] })).toBe('gain')
})

it('takes no answer about the piece of the build for one about theirs', () => {
  expect(saidOf({ status: 'wishes', wishes: [GAIN], own: OF_THEIRS })).toBe('gain')
  expect(saidOf({ status: 'wishes', wishes: [GAIN], own: null })).toBe('unknown')
  expect(saidOf({ status: 'good', wishes: [], own: null })).toBe('unknown')
  expect(saidOf('again')).toBe('reading')
  expect(standingOf({ ...ALL_KNOWN, character: 'asked', said: ['gain'] })).toBe('whose')
})
