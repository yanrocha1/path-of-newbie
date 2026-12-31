import { expect, it } from 'vitest'
import type { Poe2BuildAsks, Poe2CheckUp } from '../../../shared/poe2/engine'
import { withoutSkillsToCome } from './skills-to-come'

const full = { now: 75, cap: 75 }
const enough = { now: 100, need: 0 }
const facts: Poe2CheckUp['facts'] = {
  level: 30,
  resistances: { fire: full, cold: full, lightning: full, chaos: full },
  resistancePenalty: 0,
  campaign: false,
  rewards: { anyTaken: true, spirit: 0, fire: 0, cold: 0, lightning: 0 },
  chaosImmune: false,
  attributes: { str: enough, dex: enough, int: { now: 7, need: 70, by: { gem: 'Comet' } } },
  spiritLeft: -55,
  spirit: {
    asked: 65,
    has: 10,
    skills: [
      { name: 'Skeletal Frost Mage', from: 41, spirit: 50, isGem: true },
      { name: 'Herald of Ice', from: 14, spirit: 15, isGem: true }
    ]
  },
  emptySlots: [],
  emptyRunes: [],
  boots: null,
  charms: { worn: 1, limit: 1 },
  thaws: true,
  mana: { pool: 500, spent: 0, back: 20 }
}
const gem = (name: string, from: number, int: number) => ({
  name,
  from,
  steps: [{ from, str: 0, dex: 0, int }]
})
const asks = { gems: [gem('Comet', 41, 70), gem('Spark', 26, 48)], supports: [], pieces: [] }
const later = ['Comet', 'Skeletal Frost Mage']
const today = (found: Partial<Poe2CheckUp['facts']>, gems: readonly string[] = later) =>
  withoutSkillsToCome(
    { facts: { ...facts, ...found }, findings: [] },
    30,
    (name) => gems.includes(name),
    async () => asks as unknown as Poe2BuildAsks
  )

it('asks for what the skills of today need, and for nothing of the one still to come', async () => {
  const { findings } = await today({})
  expect(findings).toMatchObject([
    {
      basis: 'broken',
      kind: 'attribute',
      attribute: 'int',
      now: 7,
      need: 48,
      by: { gem: 'Spark' }
    },
    {
      basis: 'broken',
      kind: 'spirit',
      short: 5,
      fit: { asked: 15, off: [{ name: 'Herald of Ice' }] }
    }
  ])
})

it('lacks no Spirit when only the skill still to come asks for it', async () => {
  const [alone] = facts.spirit!.skills
  const { findings } = await today({
    attributes: { str: enough, dex: enough, int: enough },
    spiritLeft: -40,
    spirit: { asked: 50, has: 10, skills: [alone!] }
  })
  expect(findings).toEqual([])
})
