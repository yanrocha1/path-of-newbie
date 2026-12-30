import { expect, it } from 'vitest'
import type { Poe2JudgedPlace, Poe2PieceAnswer } from '../engine'
import type { PieceTriage } from '../upgrades'
import { reasonsFor, type CopiedNumbers } from './copied-reasons'

const NUMBERS: CopiedNumbers = {
  before: { damage: 100, toughness: 1000, '=FireResist': 75, '=ChaosResist': 0, '=Life': 900 },
  after: { damage: 150, toughness: 900, '=FireResist': 40, '=ChaosResist': 20, '=Life': 905 },
  minion: false,
  chaosImmune: false,
  endPenalty: false
}
const place = (change: Partial<Poe2JudgedPlace['change']> = {}): Poe2JudgedPlace =>
  ({
    slot: 'Ring 1',
    out: null,
    change: { gain: {}, worse: [], better: [], lacks: null, ...change }
  }) as unknown as Poe2JudgedPlace
const read = (
  answer: Poe2PieceAnswer,
  {
    numbers = NUMBERS,
    change = {},
    sale = null,
    level = 1
  }: {
    numbers?: CopiedNumbers
    change?: Partial<Poe2JudgedPlace['change']>
    sale?: PieceTriage | null
    level?: number
  } = {}
) =>
  reasonsFor(
    {
      answer,
      places: [place(change)],
      withRunes: null,
      reason: null,
      facts: null,
      unread: [],
      minion: false
    },
    { level, characterLevel: 50 },
    numbers,
    sale
  )
const said = ({ reasons }: ReturnType<typeof read>): string[] =>
  reasons.map((one) =>
    one.is === 'number'
      ? `${one.better ? '+' : '-'}${one.what}`
      : one.is === 'mod'
        ? one.line
        : one.is
  )

it('shows what is gained and what is lost, at most three, and counts the rest', () => {
  const choice = read('trade-off')
  expect(said(choice)).toEqual(['+damage', '-effectiveLife', '-fire'])
  expect(choice.reasons[0]).toMatchObject({ before: 100, after: 150 })
  expect(choice.moreWorse).toBe(0)
  expect(read('trade-off', { change: { lacks: { spirit: 9.5 } } })).toMatchObject({
    reasons: [
      { what: 'damage' },
      { is: 'lack', what: 'spirit', missing: 10 },
      { what: 'effectiveLife' }
    ],
    moreWorse: 1
  })
})

it('never speaks of a change too small to matter', () => {
  expect(said(read('better'))).toEqual(['+damage', '+chaos'])
})

it('lists a small loss, never one that would read the same, and still counts it when it decides', () => {
  const of = (after: Record<string, number>) => ({
    ...NUMBERS,
    before: { damage: 100, '=ManaRegenRecovery': 37.4, '=LifeRegenRecovery': 4.04 },
    after: { damage: 150, '=ManaRegenRecovery': 37.4, '=LifeRegenRecovery': 4.04, ...after }
  })
  const seen = read('trade-off', {
    numbers: of({ '=ManaRegenRecovery': 36.9, '=LifeRegenRecovery': 3.99 })
  })
  expect(said(seen)).toEqual(['+damage', '-manaRegen'])
  expect(seen.moreWorse).toBe(0)
  const unseen = read('trade-off', { numbers: of({ '=LifeRegenRecovery': 3.99 }) })
  expect(said(unseen)).toEqual(['+damage'])
  expect(unseen.moreWorse).toBe(1)
})

it('does not speak of chaos to a build it cannot hurt', () => {
  expect(said(read('better', { numbers: { ...NUMBERS, chaosImmune: true } }))).toEqual(['+damage'])
})

it('says first what the person still needs to wear it', () => {
  const later = read('better-later', { level: 62, change: { lacks: { str: 21 } } })
  expect(later.needs).toEqual([
    { is: 'level', asks: 62, has: 50 },
    { is: 'lack', what: 'str', missing: 21 }
  ])
  expect(said(later)).toEqual(['+damage', '+chaos'])
})

it.each<Poe2PieceAnswer>([
  'better-later',
  'trade-off',
  'not-better',
  'other-build',
  'cannot-tell',
  'same'
])('never hides a missing level or attribute behind “%s”', (answer) => {
  const { needs } = read(answer, { level: 90, change: { lacks: { dex: 12 } } })
  expect(needs).toMatchObject([
    { is: 'level', asks: 90, has: 50 },
    { is: 'lack', what: 'dex' }
  ])
  expect(read(answer, { level: 50 }).needs).toEqual([])
})

it('still shows a gain and a loss beside all that is missing, and counts the rest', () => {
  const choice = read('trade-off', {
    level: 90,
    change: { lacks: { str: 5, dex: 5, spirit: 9 } }
  })
  expect(choice.needs.map((one) => one.is)).toEqual(['level', 'lack', 'lack'])
  // Short of Spirit the piece still works: it is a loss.
  expect(choice.reasons).toMatchObject([{ what: 'damage' }, { is: 'lack', what: 'spirit' }])
  expect(choice.moreWorse).toBe(2)
})

it('reads the less the better the right way round', () => {
  const [one] = read('better', {
    numbers: { ...NUMBERS, before: { '=Cooldown': -8 }, after: { '=Cooldown': -4 } }
  }).reasons
  expect(one).toMatchObject({ what: 'cooldown', before: 8, after: 4, better: true })
})

it('keeps the sign of a resistance below zero', () => {
  const [one] = read('not-better', {
    numbers: { ...NUMBERS, before: { '=FireResist': 12 }, after: { '=FireResist': -12 } }
  }).reasons
  expect(one).toMatchObject({ what: 'fire', before: 12, after: -12, better: false })
})

it('counts the hits of a minion, and says whose life it is', () => {
  const minion = {
    ...NUMBERS,
    minion: true,
    before: { damage: 5, hits: 100, '=Life': 900, '=Minion.Life': 500 },
    after: { damage: 9, hits: 130, '=Life': 900, '=Minion.Life': 700 }
  }
  expect(read('better', { numbers: minion }).reasons).toMatchObject([
    { what: 'damage', minion: true, before: 100, after: 130 },
    { what: 'life', minion: true, before: 500, after: 700 }
  ])
})

it('shows what other builds want in it, instead of what it costs this one', () => {
  const line = '+100 to maximum Life'
  const sale = {
    answer: 'check-price',
    why: 'many-wanted',
    wanted: [{ mod: { line, tier: 1 } }]
  } as unknown as PieceTriage
  expect(said(read('not-better', { sale }))).toEqual([line])
  expect(said(read('not-better', { sale: { ...sale, answer: 'vendor' } }))).toEqual([
    '-effectiveLife',
    '-fire'
  ])
})

it('says first what the build was short of and no longer is, and that Spirit only once', () => {
  const numbers = {
    ...NUMBERS,
    before: { ...NUMBERS.before, '=Spirit': 29 },
    after: { ...NUMBERS.after, '=Spirit': 90 }
  }
  const change = { mends: { spirit: { was: 51, left: 0 }, str: { was: 9, left: 4 } } }
  expect(read('better', { numbers, change }).reasons.slice(0, 2)).toEqual([
    { is: 'mend', what: 'spirit', missing: 51, left: 0 },
    { is: 'mend', what: 'str', missing: 9, left: 4 }
  ])
  expect(said(read('better', { numbers, change }))).not.toContain('+spirit')
  expect(said(read('better', { numbers }))).toContain('+spirit')
  // Whatever it takes is still told.
  expect(said(read('trade-off', { numbers, change }))).toEqual(['mend', '-effectiveLife', '-fire'])
})

it('says first what it mends the most, which is what made it a choice', () => {
  const change = { mends: { dex: { was: 116, left: 83 }, int: { was: 64, left: 31 } } }
  expect(read('trade-off', { change }).reasons[0]).toEqual({
    is: 'mend',
    what: 'int',
    missing: 64,
    left: 31
  })
})

it('gives the attack and the explosion each its own name and number', () => {
  const herald = (attack: number, explosion: number): Record<string, number> => ({
    damage: attack + explosion,
    '=TotalDPS': attack,
    '=HeraldExplosion': explosion
  })
  const told = (before: Record<string, number>, after: Record<string, number>) =>
    read('trade-off', {
      numbers: { ...NUMBERS, before, after, damageSkill: 'Whirling Assault + Herald of Chayula' }
    }).reasons
  expect(told(herald(180, 179), herald(129, 190))).toMatchObject([
    { skill: 'Herald of Chayula', before: 179, after: 190, better: true },
    { skill: 'Whirling Assault', before: 180, after: 129, better: false }
  ])
  // The piece took the Herald away.
  expect(told(herald(180, 179), herald(300, 0))).toMatchObject([
    { skill: 'Whirling Assault', before: 180, after: 300, better: true },
    { skill: 'Herald of Chayula', before: 179, after: 0, better: false }
  ])
})
