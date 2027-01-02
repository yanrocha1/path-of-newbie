import { expect, it } from 'vitest'
import { lineRoles, type WithoutLine } from './line-roles'

// Numbers the engine gave for an invented Lich, with one line of the gloves taken out at a time.
const NOTHING = {
  damage: 0,
  hits: null,
  toughness: 0,
  minionToughness: null,
  area: null,
  speed: null,
  spiritUsed: 0,
  manaCost: null
}
const without = (line: string, more: Partial<WithoutLine> = {}): WithoutLine => ({
  line,
  gain: NOTHING,
  worse: [],
  lacks: null,
  after: {},
  ...more
})
const all = { before: { '=Life': 1200, '=LightningResist': 40 }, minion: false }
const rolesOf = (lines: readonly WithoutLine[]): readonly string[] =>
  lineRoles(all, lines).map(({ is }) => is)

const LIFE = without('+61 to maximum Life', {
  gain: { ...NOTHING, toughness: -0.019 },
  after: { '=Life': 1139 }
})

it('a line holds the piece by what would be lost without it', () => {
  const [life] = lineRoles(all, [LIFE])
  expect(life).toMatchObject({
    is: 'holds',
    gives: { is: 'number', what: ['life'], by: 61 }
  })
  expect(life!.worth).toBeGreaterThan(0.01)
})

it('a line something of the build asks for is never called weak', () => {
  const int = without('+41 to Intelligence', { lacks: { int: 12 }, after: { '=Int': 90 } })
  expect(lineRoles(all, [int])).toMatchObject([{ is: 'holds', asked: 'int', gives: null }])
})

it('tells apart what helps little, what is over the limit and what the engine does not read', () => {
  expect(
    rolesOf([
      without('+4 to maximum Life', {
        gain: { ...NOTHING, toughness: -0.001 },
        after: { '=Life': 1196 }
      }),
      without('+24% to Fire Resistance'),
      without('Enemies you Curse are Hindered')
    ])
  ).toEqual(['weak', 'spare', 'silent'])
})

it('what is left over is said to be enough, and a number of no known worth is not called weak', () => {
  expect(
    rolesOf([
      without('+170 to maximum Mana', { after: { '=Mana': 300 } }),
      without('+60 to Spirit', { after: { '=Spirit': 100, '+spirit': 10, spiritLeft: 10 } }),
      without('40% increased Mana Regeneration Rate', { after: { '=ManaRegenRecovery': 8 } }),
      without('12.1 Life Regeneration per second', { after: { '=LifeRegenRecovery': 2 } })
    ])
  ).toEqual(['spare', 'spare', 'spare', 'unknown'])
})

it('a line close to the usual one is never weak, however little it does', () => {
  const life = (value: number): WithoutLine =>
    without(`+${value} to maximum Life`, {
      gain: { ...NOTHING, toughness: -0.001 },
      after: { '=Life': 1200 - value },
      value,
      usual: { line: '+80 to maximum Life', value: 80 }
    })
  expect(rolesOf([life(70), life(39)])).toEqual(['holds', 'weak'])
})

it('a small number is weak even when it helps, and the usual one is told', () => {
  const usual = { line: '+33% to Lightning Resistance', value: 33 }
  const lightning = (value: number): WithoutLine =>
    without(`+${value}% to Lightning Resistance`, {
      gain: { ...NOTHING, toughness: -0.02 },
      after: { '=LightningResist': 40 - value },
      value,
      usual
    })
  expect(lineRoles(all, [lightning(9)])).toMatchObject([
    { is: 'weak', usual: usual.line, gives: { what: ['lightning'], by: 9 } }
  ])
  expect(rolesOf([lightning(17)])).toEqual(['holds'])
})
