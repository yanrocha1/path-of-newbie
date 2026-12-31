import { expect, it } from 'vitest'
import { itemByItself, jewelByItself, levelAsked } from './item-alone'
import { itemAlone } from './item-text'
import { givenBy } from './item-gives'

it('reads what the lines give, and adds up the same thing said twice', () => {
  const lines = [
    '+20 to maximum Life (implicit)',
    '+35(30-39) to maximum Life',
    '+12% to all Elemental Resistances',
    '+30% to Fire and Cold Resistances',
    '+3% to maximum Fire Resistance',
    'Adds 4 to 9 Fire Damage to Attacks',
    '10% of Physical Damage taken Recouped as Life',
    '+18 to Strength and Dexterity',
    '30% increased Movement Speed',
    '+4 to Level of all Chaos Spell Skills'
  ]
  const said = givenBy(lines).map(({ what, amount }) => `${what} ${amount}`)
  expect(said).toEqual([
    'life 55',
    'fire 42',
    'cold 42',
    'lightning 12',
    'moveSpeed 30',
    'damage null',
    'skillLevel null',
    'str 18',
    'dex 18'
  ])
})

const RING = [
  'Item Class: Rings',
  'Rarity: Rare',
  'Doom Loop',
  'Sapphire Ring',
  '--------',
  'Requires: Level 40',
  '--------',
  'Item Level: 60',
  '--------',
  '+30% to Cold Resistance (implicit)',
  '--------',
  '+55 to maximum Life'
].join('\n')
const where = { slot: 'Ring 1', why: 'unknown' } as const
const goal = (...lines: string[]) => ({ name: 'Far Band, Gold Ring', lines })

it.each([
  ['all', goal('+50 to maximum Life', '+20% to Cold Resistance'), []],
  ['some', goal('+110 to maximum Life'), []],
  ['little', goal('+111 to maximum Life'), []],
  // One that goes half the way is enough, and the others are short of it.
  ['some', goal('+300 to maximum Life', '+60% to Cold Resistance'), []],
  ['little', goal('+300 to maximum Life', '+40% to Fire Resistance'), ['fire']],
  ['some', goal('+50 to maximum Life', '+40% to Fire Resistance'), ['fire']],
  ['none', goal('+40% to Fire Resistance', '+20 to Spirit'), ['fire', 'spirit']],
  [null, goal(), []],
  [null, null, []]
])('meets %s of what the build asks there', (meets, piece, lacks) => {
  expect(itemByItself(RING, where, piece).alone).toMatchObject({ meets, lacks })
})

it('puts what the build asks first, with how far it goes', () => {
  const { reasons } = itemByItself(RING, where, goal('+45% to Cold Resistance'))
  expect(reasons).toEqual([
    { is: 'gives', what: 'cold', amount: 30, percent: true, wanted: true, goal: 45 },
    { is: 'gives', what: 'life', amount: 55, percent: false, wanted: false, goal: null }
  ])
  expect(levelAsked(RING)).toBe(40)
})

it('shows the number each line has where they do not add up, and never a name alone', () => {
  const wand = RING.replace(
    '+55 to maximum Life',
    [
      'Adds 4(3-5) to 9(8-10) Fire Damage to Spells',
      '25% increased Cold Damage',
      '+4 to Level of all Cold Spell Skills',
      '+25% to Critical Damage Bonus'
    ].join('\n')
  )
  const gives = givenBy(wand.split('\n'))
  expect(gives.filter(({ amount }) => amount === null)).toEqual([
    {
      what: 'damage',
      amount: null,
      percent: false,
      written: [
        { from: 4, to: 9, percent: false },
        { from: 25, to: null, percent: true }
      ]
    },
    {
      what: 'skillLevel',
      amount: null,
      percent: false,
      written: [{ from: 4, to: null, percent: false }]
    },
    {
      what: 'critical',
      amount: null,
      percent: false,
      written: [{ from: 25, to: null, percent: true }]
    }
  ])
  // Only the bonus of a critical hit: its number is the critical's, so no line of damage is shown.
  const bonus = RING.replace('+55 to maximum Life', '+25% to Critical Damage Bonus')
  expect(itemByItself(bonus, where, null).reasons.map((one) => 'what' in one && one.what)).toEqual([
    'cold',
    'critical'
  ])
})

it('never drops a line of any other item without saying so, and keeps it for the open card', () => {
  const usual = RING.replace(
    '+55 to maximum Life',
    '+55 to maximum Life\n+20% to Fire Resistance\n+15% to Lightning Resistance\n+12 to Strength'
  )
  const { alone, reasons } = itemByItself(usual, where, null)
  expect(reasons).toHaveLength(3)
  expect(alone.more).toBe(2)
  const all = [...reasons, ...alone.rest!].map((one) => 'what' in one && one.what)
  expect(all.toSorted()).toEqual(['cold', 'fire', 'life', 'lightning', 'str'])
  // One of none of the usual lines, as many uniques.
  const odd = RING.replace('+30% to Cold Resistance (implicit)', 'Grants 1 odd thing').replace(
    '+55 to maximum Life',
    'Grants 2 odd things\nGrants 3 odd things\nGrants 4 odd things'
  )
  expect(itemByItself(odd, where, null).alone).toMatchObject({
    more: 1,
    rest: [{ is: 'mod', line: 'Grants 4 odd things' }]
  })
  expect(itemByItself(RING, where, null).alone).not.toHaveProperty('more')
})

it('never drops a line of a jewel without saying so, and shows the damage first', () => {
  const jewel = (...lines: readonly string[]) =>
    [
      'Item Class: Jewels',
      'Rarity: Rare',
      'Doom Star',
      'Emerald',
      '--------',
      'Item Level: 80',
      '--------',
      ...lines
    ].join('\r\n')
  const three = [
    '4% increased Attack Speed',
    '14% increased Elemental Ailment Threshold',
    'Herald Skills deal 24(10-25)% increased Damage'
  ]
  const { alone, reasons } = jewelByItself(jewel(...three))
  expect(alone.more).toBeUndefined()
  expect(reasons).toEqual([
    { is: 'mod', line: 'Herald Skills deal 24% increased Damage', tier: null },
    {
      is: 'gives',
      what: 'attackSpeed',
      amount: 4,
      percent: true,
      wanted: false,
      goal: null
    },
    { is: 'mod', line: '14% increased Elemental Ailment Threshold', tier: null }
  ])
  const five = jewel(
    ...three,
    '+5% to Fire Resistance',
    'Corrupted Blood cannot be inflicted on you'
  )
  expect(jewelByItself(five)).toMatchObject({ alone: { more: 2 } })
  expect(jewelByItself(five, Infinity).reasons).toHaveLength(5)
  const howTo =
    'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.'
  expect(itemAlone(`${five}\r\n--------\r\n${howTo}`)).toBe(five)
})
