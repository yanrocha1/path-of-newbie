import { describe, expect, it } from 'vitest'
import type { Poe2LineRole, Poe2PieceWish } from '../engine/piece-wishes'
import { asJudged, judgePiece, NO_SPACE, type PieceKnown, type PieceReport } from './piece-verdict'

const role = (line: string, is: Poe2LineRole['is'], worth = 0): Poe2LineRole => ({
  line,
  is,
  gives: null,
  worth
})
const wish = (instead: string | null, better = false): Poe2PieceWish => ({
  lines: ['30% increased Spell Damage'],
  instead,
  better,
  gain: { is: 'share', what: 'damage', minion: false, by: 0.08 }
})
const REPORT: PieceReport = {
  slot: 'Helmet',
  status: 'good',
  lines: [role('+20 to maximum Life', 'holds', 0.02), role('+80 to maximum Life', 'holds', 0.09)],
  wishes: [],
  free: 0,
  search: null
}
const judge = (more: Partial<PieceKnown> = {}, report: Partial<PieceReport> | null = {}) =>
  judgePiece({
    slot: 'Helmet',
    is: 'worn',
    report: report && { ...REPORT, ...report },
    space: NO_SPACE,
    step: null,
    search: 'done',
    lacksPieces: false,
    knowsDamage: true,
    ...more
  })

describe('good and wanting come only from what was measured', () => {
  it('without a measure no piece is good or wanting, and it says what is missing', () => {
    const space = { sockets: 1, quality: 20 }
    expect(judge({ space, search: 'working' }, null)).toEqual({
      verdict: 'waiting',
      why: { is: 'looking' }
    })
    expect(judge({ space, search: 'none' }, null).why).toEqual({ is: 'ask' })
    expect(judge({ space, lacksPieces: true }, null)).toEqual({
      verdict: 'unmeasured',
      why: { is: 'without-pieces' }
    })
    expect(judge({}, { status: 'not-measured' }).why).toEqual({ is: 'failed' })
    expect(judge({ slot: 'Charm 1' }, null).why).toEqual({ is: 'kind' })
    expect(judge({ slot: 'Weapon 1', knowsDamage: false }).why).toEqual({ is: 'without-damage' })
    expect(judge({ slot: 'Weapon 1 Swap' }, { idle: true }).why).toEqual({ is: 'idle' })
  })

  it('a place the app was not told of is not empty, and one said to be bare is', () => {
    expect(judge({ is: 'unknown' }, null).verdict).toBe('unseen')
    expect(judge({ is: 'unknown', slot: 'Jewel 7' }, null).why).toEqual({ is: 'copy-jewel' })
    expect(judge({ is: 'bare' }, null).verdict).toBe('empty')
    expect(judge({ is: 'not-said' }, null)).toEqual({
      verdict: 'unmeasured',
      why: { is: 'not-in-build' }
    })
  })
})

it('a piece the search did not get to was not looked at yet, which is no failure', () => {
  expect(judge({ search: 'stopped' }, null)).toEqual({
    verdict: 'waiting',
    why: { is: 'stopped' }
  })
})

describe('without the damage of the skill', () => {
  const unknown = { verdict: 'unmeasured', why: { is: 'without-damage' } }

  it('no piece is good, and no weapon says anything', () => {
    for (const slot of ['Amulet', 'Weapon 1', 'Weapon 2', 'Weapon 2 Swap']) {
      expect(judge({ slot, knowsDamage: false })).toEqual(unknown)
    }
  })

  it('a line only the damage could tell of is not known, and gives its place to nothing', () => {
    const spell = '30% increased Spell Damage'
    const life: Poe2PieceWish = {
      ...wish(spell),
      gain: { is: 'number', what: ['life'], minion: false, by: 80, short: null }
    }
    const found = {
      status: 'wishes',
      wishes: [life],
      gains: [life],
      lines: [role(spell, 'silent'), role('+80 to maximum Life', 'holds', 0.09)]
    } as const
    expect(asJudged(found, false)).toMatchObject({
      status: 'good',
      wishes: [],
      lines: [{ is: 'unknown' }, { is: 'holds' }]
    })
    expect(asJudged(found, true)).toMatchObject({ status: 'wishes', lines: [{ is: 'silent' }, {}] })
    const gives = { is: 'share', what: 'damage', minion: false, by: 0.19 } as const
    const hit = { ...role(spell, 'holds', 0.19), gives }
    expect(asJudged({ ...found, lines: [hit] }, false).lines).toMatchObject([
      { is: 'unknown', gives: null }
    ])
  })
})

describe('the reason is the true one', () => {
  it('a good piece is held by the line that gives the most', () => {
    expect(judge()).toMatchObject({
      verdict: 'good',
      why: { is: 'held', by: { line: '+80 to maximum Life' } }
    })
  })

  it('names the line that would give its place, and how', () => {
    const lines = [role('+9% to Fire Resistance', 'spare'), role('+3 to Strength', 'weak')]
    const whyOf = (one: Poe2PieceWish) => judge({}, { status: 'wishes', lines, wishes: [one] }).why
    expect(whyOf(wish('+9% to Fire Resistance'))).toEqual({
      is: 'spare',
      line: '+9% to Fire Resistance'
    })
    expect(whyOf(wish('+3 to Strength'))).toEqual({ is: 'weak', line: '+3 to Strength' })
    expect(whyOf(wish('+3 to Strength', true))).toEqual({ is: 'low', line: '+3 to Strength' })
    // A step for what is missing may ask for it in the place of a good line.
    const step = { isFirst: false, wishes: [wish('+80 to maximum Life')] }
    expect(judge({ step }).why).toEqual({ is: 'asked' })
  })

  it('names the room that is left: a line, then a socket, then quality', () => {
    const wishes = [wish(null)]
    const space = { sockets: 1, quality: 5 }
    expect(judge({ space }, { status: 'wishes', wishes, free: 2 }).why).toEqual({
      is: 'line',
      free: 2
    })
    expect(judge({ space })).toEqual({ verdict: 'better', why: { is: 'socket', free: 1 } })
    expect(judge({ space: { sockets: 0, quality: 5 } }).why).toEqual({ is: 'quality', left: 5 })
  })

  it('only the piece of the first step to buy is the one to change first', () => {
    const step = { isFirst: true, wishes: [wish(null)] }
    expect(judge({ step }).verdict).toBe('first')
    expect(judge({ step: { ...step, isFirst: false } }).verdict).toBe('better')
    // Nothing was measured for it there: the piece is what its own numbers say.
    expect(judge({ step: { isFirst: true, wishes: [] } }).verdict).toBe('good')
  })
})
