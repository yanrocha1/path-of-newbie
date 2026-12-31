import { expect, it } from 'vitest'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import type { OwnNumbers } from '../../../../shared/poe2/live'
import { textsIn } from '../i18n/texts'
import type { OwnMeasuring } from '../live/own-numbers-store'
import { pretendStats } from './pretend-build.fixture-data'
import { numbersPart } from './shown-panel'

const texts = textsIn('pt')
const stats = pretendStats({ spec: 1, itemSet: 1, skillSet: 1 })
const KNOWN = {
  status: 'calculated',
  stats,
  ownPieces: 9,
  unread: [],
  withoutAscendancy: false,
  progress: 'end'
} as const satisfies OwnNumbers
const say = (own: OwnMeasuring): ReturnType<typeof numbersPart> =>
  numbersPart(texts, ENGLISH_WORDS, own, { stats: {} } as never, null, null)
const damageIn = (offence: Partial<typeof stats.offence>): number | null | undefined => {
  const numbers = { ...KNOWN, stats: { ...stats, offence: { ...stats.offence, ...offence } } }
  return say({ numbers, isMeasuring: false }).numbers.find(({ id }) => id === 'damage')?.value
}

it('says what the numbers count only when they are the ones of now', () => {
  expect(say({ numbers: KNOWN, isMeasuring: false }).numbersNote).toMatch(/^Contando seu nível/)
  expect(say({ numbers: null, isMeasuring: true, last: KNOWN }).numbersNote).toBeNull()
  const resources = { ...stats.resources, spirit: null }
  const unknown = { ...KNOWN, stats: { ...stats, resources }, progress: 'unknown' } as const
  expect(say({ numbers: null, isMeasuring: true, last: unknown }).numbersNote).toBe(
    texts.t('liveSeeInGame')
  )
})

it('says of which skill the damage is, or that it adds up several', () => {
  const skillIn = (offence: Partial<typeof stats.offence>): string | null | undefined => {
    const numbers = { ...KNOWN, stats: { ...stats, offence: { ...stats.offence, ...offence } } }
    return say({ numbers, isMeasuring: false }).numbers.find(({ id }) => id === 'damage')?.skill
  }
  const one = [{ name: 'Comet', dps: 120, count: 1 }]
  const two = [...one, { name: 'Fireball', dps: 90, count: 1 }]
  expect(skillIn({ fullDps: 0, combinedDps: 120 })).toBe('Essence Drain')
  expect(skillIn({ fullDps: 120, skills: one })).toBe('Comet')
  expect(skillIn({ fullDps: 120, skills: two })).toBe(texts.t('numbersTotal'))
  expect(skillIn({ fullDps: 0, combinedDps: 0, totalDps: 0 })).toBeFalsy()
})

it('never tells a damage of zero: it is one the app does not know', () => {
  expect(damageIn({ fullDps: 0, combinedDps: 120, totalDps: 90 })).toBe(120)
  expect(damageIn({ fullDps: 0, combinedDps: 0, totalDps: 0 })).toBeNull()
  expect(damageIn({ fullDps: null, combinedDps: null, totalDps: null })).toBeNull()
  // Before anything is known there is nothing to say of it.
  expect(say({ numbers: null, isMeasuring: true }).numbers.map(({ id }) => id)).not.toContain(
    'damage'
  )
})
