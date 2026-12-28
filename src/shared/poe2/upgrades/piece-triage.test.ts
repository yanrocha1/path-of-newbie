import { describe, expect, it } from 'vitest'
import type { Poe2PieceFacts, Poe2PieceMod } from '../engine/piece-judgement'
import { triagePiece } from './piece-triage'

const LIFE = 'explicit.stat_3299347043'
const FIRE = 'explicit.stat_3372524247'
const COLD = 'explicit.stat_4220027924'
const FIRE_TO_ATTACKS = 'explicit.stat_1573130764'
const SPELL_LEVEL = 'explicit.stat_124131830'
const LIGHTNING_DAMAGE = 'explicit.stat_2231156303'
const LIGHTNING = 'explicit.stat_1671376347'
const CHAOS = 'explicit.stat_2923486259'
const NEVER_MEASURED = 'explicit.stat_1'
const MANA = 'explicit.stat_1050105434'
const CAST_SPEED = 'explicit.stat_2891184298'
const LIGHT_RADIUS = 'explicit.stat_1263695895'
const mod = (id: string, tier: number | null): Poe2PieceMod => ({
  line: id,
  value: 1,
  tier,
  tiers: tier === null ? null : 8,
  likeTier: tier,
  likeTiers: tier === null ? null : 8,
  ids: [id]
})
const ring = (mods: readonly Poe2PieceMod[], rest: Partial<Poe2PieceFacts> = {}) => ({
  unread: [],
  facts: {
    name: 'Ring',
    title: null,
    base: 'Ring',
    unique: false,
    kind: 'gear' as const,
    level: 60,
    itemLevel: 75,
    characterLevel: 90,
    sockets: 0,
    exceptional: false,
    category: 'accessory.ring',
    mods,
    wornAt: null,
    same: false,
    ...rest
  }
})

describe('triagePiece', () => {
  it.each([
    ['check-price', ring([mod(LIFE, 1), mod(FIRE, 2), mod(COLD, 4)])],
    ['maybe', ring([mod(LIFE, 1), mod(FIRE, 1)])],
    ['vendor', ring([mod(LIFE, 1), mod(FIRE, 4), mod(COLD, 4)])],
    ['vendor', ring([mod(LIFE, 1), mod(FIRE, 7)])],
    // Five fair mods that one build wants together are not nothing.
    ['maybe', ring([LIFE, FIRE, COLD, LIGHTNING, CHAOS].map((id) => mod(id, 4)))],
    ['vendor', ring([mod(LIFE, 7), mod(LIGHT_RADIUS, 1)])],
    ['cannot-tell', ring([mod(LIFE, 7), mod(NEVER_MEASURED, 1)])],
    // Good mods that no build wants together do not add up.
    ['maybe', ring([mod(FIRE_TO_ATTACKS, 1), mod(LIGHTNING_DAMAGE, 1), mod(SPELL_LEVEL, 1)])],
    // Only what it is sure nobody asks for may be thrown away.
    ['maybe', ring([mod(LIFE, null)])],
    ['maybe', ring([], { itemLevel: 82 })],
    ['maybe', ring([], { exceptional: true })],
    // A plain base may be worth a lot, and its mods say nothing of it.
    ['cannot-tell', ring([])],
    // No sample wants these, but there is only one that casts.
    ['maybe', ring([mod(MANA, 1), mod(CAST_SPEED, 1)])],
    ['vendor', ring([mod(MANA, 1), mod(CAST_SPEED, 3)])],
    ['cannot-tell', { ...ring([mod(LIFE, 7)]), unread: ['Something new'] }],
    ['cannot-tell', ring([mod(LIFE, 1)], { category: 'jewel' })],
    ['check-price', ring([], { unique: true })]
  ])('says %s', (answer, piece) => {
    expect(triagePiece(piece).answer).toBe(answer)
  })
})
