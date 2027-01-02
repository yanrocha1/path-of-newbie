import { expect, it } from 'vitest'
import type { Poe2CheckUp, Poe2CheckUpFacts } from '../engine/check-up'
import { checkUp } from '../upgrades/check-up'
import { brokenSteps } from './broken-steps'

const NONE = { spirit: 0, fire: 0, cold: 0, lightning: 0, anyTaken: true }
const keeps = (name: string, spirit: number) => ({ name, spirit, from: 1, isGem: true })
/** An invented guide at the end: 116 of Spirit short, and nothing else but what is changed. */
const facts = {
  level: 80,
  campaign: false,
  resistancePenalty: 60,
  resistances: {
    fire: { now: 75, cap: 75 },
    cold: { now: 75, cap: 75 },
    lightning: { now: 75, cap: 75 },
    chaos: { now: 75, cap: 75 }
  },
  chaosImmune: false,
  rewards: NONE,
  attributes: {
    str: { now: 50, need: 0 },
    dex: { now: 50, need: 0 },
    int: { now: 116, need: 137, by: { gem: 'Blasphemy' } }
  },
  spiritLeft: -116,
  spirit: {
    asked: 216,
    has: 100,
    skills: [keeps('Blasphemy', 60), keeps('Grim Feast', 60), keeps('Herald of Ash', 30)]
  },
  emptySlots: [],
  emptyRunes: [],
  boots: null,
  charms: { worn: 1, limit: 1 },
  mana: { pool: 1000, spent: 0, back: 10 },
  thaws: true
} as unknown as Poe2CheckUpFacts
const of = (left: Record<string, number>, change: Partial<Poe2CheckUpFacts> = {}) => {
  const all = { ...facts, ...change }
  const read = { facts: all, findings: checkUp(all) } as Poe2CheckUp
  return brokenSteps(read, {
    level: 80,
    uncounted: { left },
    mainHand: null,
    unseen: true,
    bare: []
  })
}

it('is sure of what is short only when every bonus of the campaign is known', () => {
  expect(of({}).steps).toMatchObject([
    { kind: 'attribute', now: 116, need: 137 },
    { kind: 'spirit', short: 116, off: ['Blasphemy', 'Grim Feast'] }
  ])
  expect(of({}).steps.every((step) => !('maybe' in step))).toBe(true)
})

it('turns off and looks for no more than the best case needs, with some bonus not known', () => {
  const [attribute, spirit] = of({ spirit: 70, int: 5 }).steps
  expect(attribute).toMatchObject({ kind: 'attribute', maybe: 5 })
  expect(spirit).toMatchObject({ kind: 'spirit', short: 116, maybe: 70, off: ['Grim Feast'] })
  const minOf = (step: typeof spirit): unknown =>
    step && 'buy' in step ? step.buy.search.stats[0]?.filters[0]?.value : null
  expect([minOf(attribute), minOf(spirit)]).toEqual([{ min: 16 }, { min: 46 }])
})

it('only suspects what the bonuses nobody knows of may cover whole', () => {
  const found = of({ spirit: 116, int: 25 })
  expect(found.steps).toEqual([])
  expect(found.unsure).toEqual(['attribute', 'spirit'])
})

it('goes by the bonuses of the person, and not by those the tree could have', () => {
  // None taken, and the app knows that they were left behind.
  const none = { ...NONE, spirit: 116, fire: 30, anyTaken: false }
  const fire = { ...facts.resistances, fire: { now: 50, cap: 75 } }
  const found = of({ fire: 10 }, { rewards: none, resistances: fire })
  expect(found.unsure).toEqual([])
  expect(found.steps).toMatchObject([
    { kind: 'attribute' },
    { kind: 'spirit', short: 116 },
    { kind: 'resistance', low: [{ element: 'fire', now: 50, maybe: 10 }] }
  ])
})

it('does not ask to copy what the person said is not there', () => {
  const findings = [
    { basis: 'missing', kind: 'empty-slot', slot: 'Boots' },
    { basis: 'missing', kind: 'empty-slot', slot: 'Gloves' },
    { basis: 'missing', kind: 'empty-charms', count: 1 }
  ] as const
  const { steps } = brokenSteps({ facts, findings } as unknown as Poe2CheckUp, {
    level: 80,
    uncounted: { left: {} },
    mainHand: null,
    unseen: true,
    bare: ['Boots']
  })
  expect(steps).toMatchObject([
    { kind: 'copy', slots: ['Gloves'] },
    { kind: 'empty', slot: 'Boots', said: true }
  ])
})

const withSockets = (unseen: boolean) =>
  brokenSteps(
    {
      facts,
      findings: [
        ...[21984, 26725, 28475].map((socket) => ({
          kind: 'empty-slot' as const,
          basis: 'missing' as const,
          slot: `Jewel ${socket}`
        })),
        { kind: 'empty-charms', basis: 'missing', count: 2 }
      ]
    },
    { level: 80, uncounted: { left: {} }, mainHand: null, unseen, bare: [] }
  ).steps

it('never tells of a jewel or a Charm to get for a place it only has not seen', () => {
  expect(withSockets(true)).toEqual([])
})

it('says once how many sockets are empty, when it knows they are', () => {
  expect(withSockets(false)).toMatchObject([
    { kind: 'charm', count: 2 },
    { kind: 'socket', point: 21984, count: 3 }
  ])
})
