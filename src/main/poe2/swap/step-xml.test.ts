import { expect, it } from 'vitest'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import { parsePob2Xml } from '../build/pob-parser'
import { steppedXml } from './step-xml'
import { PRETEND_SUPPORTS, PRETEND_XML } from './swap-pretend.test-support'

const gems = [...PRETEND_SUPPORTS.values()]
const magnified = gems[1]!
const ring = 'Rarity: RARE\nNew Loop\nSapphire Ring\n+55 to maximum Life & "more"'
const jewel = 'Rarity: RARE\nNew Eye\nEmerald\n+5 to Dexterity'
const read = (xml: string) => parsePob2Xml(xml, { kind: 'code', importedAt: '' })

it('writes changes of every kind at once, and nothing else', () => {
  const next = steppedXml(
    PRETEND_XML,
    {
      ...UNCHANGED_PLAN,
      supports: [
        { group: 1, index: 2, gemId: magnified.gemId },
        { group: 1, index: 3, gemId: gems[0]!.gemId }
      ],
      add: [6, 7, 8],
      remove: [5],
      mainOnly: [8],
      attributes: [
        { id: 6, attribute: 'Intelligence' },
        { id: 2, attribute: 'Dexterity' }
      ]
    },
    {
      items: [
        { slot: 'Ring 1', raw: ring },
        { slot: 'Amulet', raw: ring },
        { slot: 'Jewel 7', raw: jewel }
      ],
      weaponSet: 2
    },
    gems,
    null
  )
  const { sets } = read(next)
  const [, tree] = sets.trees
  expect(tree).toMatchObject({
    nodes: [1, 2, 3, 4, 6, 7, 8],
    weaponSet1Nodes: [],
    weaponSet2Nodes: [8],
    attributeOverrides: { str: [], dex: [2], int: [6] },
    sockets: { 7: '10' }
  })
  expect(sets.trees[0]!.nodes).toEqual([1, 2])
  const { slots } = sets.items[0]!
  expect([slots['Ring 1'], slots.Amulet, slots['Weapon 2']].map((item) => item?.name)).toEqual([
    'New Loop',
    'New Loop',
    'Old Focus'
  ])
  expect(sets.skills[1]!.groups[1]!.gems.map(({ name }) => name)).toEqual([
    'Contagion',
    'Magnified Area II',
    'Swift Affliction I'
  ])
  expect(next).toContain('<Notes>As &lt;they&gt; wrote it</Notes>')
  expect(next).toContain('<PlayerStat stat="Mana" value="77"/>')
})

it.each([
  ['a group the file does not have', { supports: [{ group: 9, index: 1 }] }],
  ['a support nobody knows', { supports: [{ group: 1, index: 2, gemId: 'made-up' }] }],
  ['a skill the file does not have', { gems: [{ group: 9, quality: 20 }] }]
])('refuses %s', (_name, change) => {
  expect(() =>
    steppedXml(
      PRETEND_XML,
      { ...UNCHANGED_PLAN, ...change },
      { items: [], weaponSet: 1 },
      gems,
      null
    )
  ).toThrow()
})

it('raises the skill of a group and leaves its supports as they were', () => {
  const next = steppedXml(
    PRETEND_XML,
    { ...UNCHANGED_PLAN, gems: [{ group: 1, quality: 20 }] },
    { items: [], weaponSet: 1 },
    gems,
    null
  )
  const qualities = (xml: string) =>
    read(xml).sets.skills.map(({ groups }) =>
      groups.map((group) => group.gems.map((one) => one.quality))
    )
  const before = qualities(PRETEND_XML)
  const after = qualities(next)
  const changed = before.flatMap((groups, set) =>
    groups.flatMap((all, group) =>
      all.flatMap((was, at) =>
        was === after[set]![group]![at] ? [] : [[at, after[set]![group]![at]]]
      )
    )
  )
  expect(changed).toEqual([[0, 20]])
})
