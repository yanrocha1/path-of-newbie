import path from 'node:path'
import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { FILTER_STEPS, type FilterStep, type Keepable } from '../../../shared/poe2/session-help'
import fromTheGame from '../item-language/data/portuguese.json'
import { baseListReader, familyOf, type ItemBase } from './base-list'
import { raisedBase, raisedText } from './filter-family'
import { stepOfMoment } from './filter-moment'
import { FAMILY_NAMES, familyFile, readFilter, type GroundItem } from './filter-reader.test-support'
import { doubtsIn, SURE_CLASSES, sureHide } from './filter-rules'
import { filterText } from './filter-text'
import type { HelpedPerson } from './piece-statuses'
import { soughtBases } from './sought-bases'
import { wantedPieces } from './wanted-pieces'

const bases = await baseListReader(path.resolve('resources/pob-engine/pob'))()
const all = [...bases.values()]
const goal = (base: string, rarity = 'RARE') => ({ name: 'Dawn Song', base, rarity, lines: [] })
const ARCHER = {
  'Weapon 1': goal('Warden Bow'),
  'Weapon 2': goal('Broadhead Quiver'),
  'Body Armour': goal('Leather Vest'),
  Helmet: goal('Shabby Hood'),
  Gloves: goal('Suede Bracers'),
  Boots: goal('Rawhide Boots'),
  Belt: goal('Rawhide Belt'),
  'Ring 1': goal('Iron Ring'),
  Amulet: goal('Crimson Amulet'),
  'Charm 1': goal('Thawing Charm')
}
const MACE = {
  ...ARCHER,
  'Weapon 1': goal('Wooden Club'),
  'Weapon 2': goal('Splintered Tower Shield')
}
const buildOf = (sets: readonly object[]): Poe2Build =>
  ({
    source: { kind: 'code' },
    character: { level: 1 },
    sets: {
      trees: [{ index: 1, title: 'all' }],
      skills: [],
      configs: [],
      activeTreeIndex: 1,
      activeSkillSetId: '1',
      activeItemSetId: '1',
      activeConfigSetId: '1',
      items: sets.map((slots, at) => ({
        id: String(at + 1),
        title: `Level ${at * 90 + 1}`,
        slots
      }))
    }
  }) as unknown as Poe2Build
const person = (level: number, build = buildOf([ARCHER])): HelpedPerson => ({
  character: 'c1',
  buildKey: 'played/b1/0',
  build,
  itemSetId: '1',
  level,
  worn: []
})
const LEVEL_AT: Readonly<Record<FilterStep, number>> = { 0: 5, 1: 30, 2: 55, 3: 66, 4: 78, 5: 92 }

function textAt(
  step: FilterStep,
  {
    level = LEVEL_AT[step],
    build,
    keep = [],
    under = null
  }: { level?: number; build?: Poe2Build; keep?: readonly Keepable[]; under?: string | null } = {}
): string {
  const who = person(level, build)
  const wanted = wantedPieces({ ...who, bases, statuses: {} })
  const sought = soughtBases(who, wanted, bases)
  const cleaning = step === 0 ? null : { step, level, sought, keep }
  return filterText(wanted, under, bases, { keep, cleaning })
}

const RARITIES = ['Normal', 'Magic', 'Rare', 'Unique'] as const
const item = (base: Pick<ItemBase, 'name'> & { itemClass: string }, more: Partial<GroundItem>) => ({
  itemClass: base.itemClass,
  base: base.name,
  rarity: 'Normal' as const,
  itemLevel: 70,
  areaLevel: 70,
  quality: 0,
  sockets: 0,
  ...more
})
const AREAS = [1, 14, 30, 46, 60, 65, 74, 79, 82]
/** Every base there is, in every rarity and in areas of every part of the game. */
const gear: readonly GroundItem[] = all.flatMap((base) =>
  RARITIES.flatMap((rarity) =>
    AREAS.map((area) => item(base, { rarity, areaLevel: area, itemLevel: area }))
  )
)
const other = (itemClass: string, ...names: readonly string[]) =>
  names.flatMap((name) =>
    AREAS.flatMap((areaLevel) =>
      (['Normal', 'Magic', 'Rare'] as const).map((rarity) =>
        item({ name, itemClass }, { areaLevel, itemLevel: areaLevel, rarity })
      )
    )
  )
const notGear: readonly GroundItem[] = [
  ...other('Stackable Currency', 'Divine Orb', 'Exalted Orb', 'Chaos Orb', 'Regal Shard'),
  ...other('Stackable Currency', 'Greater Orb of Transmutation', 'Pretend Orb of 0.6'),
  ...other('Uncut Skill Gems', 'Uncut Skill Gem'),
  ...other('Uncut Support Gems', 'Uncut Support Gem'),
  ...other('Uncut Spirit Gems', 'Uncut Spirit Gem'),
  ...other('Skill Gems', 'Pretend Gem'),
  ...other('Jewels', 'Ruby', 'Emerald', 'Time-Lost Sapphire'),
  ...other('Augment', 'Iron Rune', 'Pretend Soul Core'),
  ...other('Waystones', 'Waystone (Tier 1)', 'Waystone (Tier 15)'),
  ...other('Tablet', 'Breach Tablet'),
  ...other('Map Fragments', 'Pretend Fragment'),
  ...other('Vault Keys', 'Pretend Key'),
  ...other('Pinnacle Keys', 'Pretend Key'),
  ...other('Quest Items', 'Pretend Quest Item'),
  ...other('Omen', 'Pretend Omen'),
  ...other('Relics', 'Urn Relic'),
  ...other('Pretend Class of 0.6', 'Pretend Thing'),
  // New in the game, of a class the app knows.
  ...other('Body Armours', 'Pretend Plate of 0.6'),
  ...other('Belts', 'Pretend Belt of 0.6'),
  ...other('Life Flasks', 'Pretend Flask of 0.6')
]
const worthMore: readonly GroundItem[] = all.flatMap((base) => [
  item(base, { quality: 1 }),
  item(base, { quality: 20, rarity: 'Magic', areaLevel: 82 }),
  item(base, { sockets: 2, rarity: 'Rare', areaLevel: 82 }),
  item(base, { sockets: 3, itemLevel: 40, areaLevel: 40 }),
  item(base, { rarity: 'Magic', modTier: 5, areaLevel: 82 }),
  item(base, { rarity: 'Rare', modTier: 5, areaLevel: 70 }),
  item(base, { rarity: 'Rare', twiceCorrupted: true, areaLevel: 82 }),
  item(base, { alwaysShow: true, areaLevel: 82 })
])
const toMake = all
  .filter(
    (base) =>
      ['Rings', 'Amulets', 'Belts'].includes(base.itemClass) ||
      (!/Flasks|Charms/.test(base.itemClass) &&
        base.level > 0 &&
        base.level === Math.max(...familyOf(bases, base).map(({ level }) => level)))
  )
  .map((base) => item(base, { itemLevel: 82, areaLevel: 82 }))
const never: readonly GroundItem[] = [
  ...gear.filter(({ rarity, itemClass }) => rarity === 'Unique' || itemClass === 'Charms'),
  ...notGear,
  ...worthMore,
  ...toMake
]
const nameOf = (one: GroundItem): string =>
  `${one.rarity} ${one.base} (${one.itemClass}) area ${one.areaLevel} item ${one.itemLevel}`
const hiddenBy = (text: string, items: readonly GroundItem[]): string[] => {
  const shows = readFilter(text)
  return items.filter((one) => !shows(one)).map(nameOf)
}
const family = FAMILY_NAMES.map((name) => ({ id: `${name}.filter`, name }))
/** The person's own is the softest, and each step took the next one. */
const raisedAt = (step: FilterStep, raise: number): string => {
  const { id, raised } = raisedBase(family, family[0]!.id, raise, step)
  return raised === 0
    ? familyFile(0)
    : raisedText(familyFile(0), familyFile(family.findIndex((one) => one.id === id)), bases)!
}

it.each(FILTER_STEPS)('hides nothing of what never goes, at step %i', (step) => {
  expect(never.length).toBeGreaterThan(4_000)
  for (const build of [buildOf([ARCHER]), buildOf([ARCHER, MACE]), buildOf([{}])]) {
    expect(hiddenBy(textAt(step, { build }), never)).toEqual([])
  }
})

it.each(FILTER_STEPS)('nor with a stricter filter of the family under it, at step %i', (step) => {
  const under = raisedAt(step, step)
  // The strict ones do hide some of it by themselves.
  expect(hiddenBy(familyFile(4), never).length).toBeGreaterThan(100)
  const text = textAt(step, { under })
  // Only what the filter the person picked hides already, and no unique or other thing.
  expect(hiddenBy(text, never).filter((name) => !name.startsWith('Normal'))).toEqual([])
  const ownHides = new Set(hiddenBy(familyFile(0), never))
  expect(hiddenBy(text, never).filter((name) => !ownHides.has(name))).toEqual([])
})

it('hides at each step at least what the one before hid, and something more', () => {
  for (const isRaised of [false, true]) {
    const each = FILTER_STEPS.map((step) => {
      const under = isRaised ? raisedAt(step, step) : null
      return new Set(hiddenBy(textAt(step, { level: 92, under }), gear))
    })
    for (const [before, now] of each.slice(1).map((one, place) => [each[place]!, one] as const)) {
      const shownAgain = [...before].filter((name) => !now.has(name))
      // What is worth making comes back from under the person's own filter.
      expect(shownAgain.filter((name) => !isRaised || !/^Normal .* item 82$/.test(name))).toEqual(
        []
      )
      expect(now.size).toBeGreaterThan(before.size)
    }
  }
})

it('leaves to the filter of the person what it shows for what it is, and what it hides', () => {
  const under = [
    'Show',
    '\tCorrupted False',
    '\tRarity Normal',
    '\tBaseType == "Heavy Belt"',
    'Show',
    '\tRarity Normal Magic Rare',
    '\tBaseType == "Grasping Mail"',
    'Show',
    '\tAreaLevel >= 65',
    '\tRarity Normal Magic Rare',
    '\tBaseType == "Fine Belt" "Rusted Cuirass"',
    'Hide',
    '\tRarity Normal Magic Rare',
    '\tAreaLevel >= 65',
    '\tClass == "Rings" "Belts" "Body Armours"',
    ''
  ].join('\r\n')
  const own = readFilter(under)
  const [belt, mail, fine, plate, ring] = [
    'Heavy Belt',
    'Grasping Mail',
    'Fine Belt',
    'Rusted Cuirass',
    'Lazuli Ring'
  ].map((name) => bases.get(name)!)
  for (const step of FILTER_STEPS) {
    const shows = readFilter(textAt(step, { under }))
    // Odd ones, that fetch a price even plain.
    expect(shows(item(belt!, {}))).toBe(true)
    for (const rarity of ['Normal', 'Magic', 'Rare'] as const) {
      expect(shows(item(mail!, { rarity }))).toBe(true)
    }
    // With a part of the game in the block, it is of the level and not of the base.
    expect(shows(item(fine!, {}))).toBe(step < 4)
    expect(shows(item(plate!, {}))).toBe(step < 1)
    // A clean filter never shows what a stricter one of the person hid.
    for (const one of [{ itemLevel: 82, areaLevel: 82 }, { quality: 12 }, { sockets: 2 }]) {
      expect(own(item(ring!, one))).toBe(false)
      expect(shows(item(ring!, one))).toBe(false)
    }
  }
})

it('cleans every class of gear, and keeps the bases of the build now and at the next stage', () => {
  const shows = readFilter(textAt(5, { build: buildOf([ARCHER, MACE]) }))
  const gone = new Set(gear.filter((one) => !shows(one)).map(({ itemClass }) => itemClass))
  expect(SURE_CLASSES.filter((one) => !gone.has(one))).toEqual(['Charms', 'Stackable Currency'])
  for (const { base } of Object.values({ ...ARCHER, x: goal('Wooden Club') })) {
    for (const rarity of ['Normal', 'Magic', 'Rare'] as const) {
      expect([base, shows(item(bases.get(base)!, { rarity }))]).toEqual([base, true])
    }
  }
  // Not of the next stage: a build with only the first one lets it go.
  const alone = readFilter(textAt(5, { build: buildOf([ARCHER]) }))
  expect(alone(item(bases.get('Wooden Club')!, {}))).toBe(false)
})

it('each step cuts what it says, and small currency only at the last', () => {
  const shows = FILTER_STEPS.map((step) => readFilter(textAt(step)))
  const firstGone = (one: GroundItem): number => shows.findIndex((see) => !see(one))
  const club = bases.get('Wooden Club')!
  const ring = bases.get('Iron Ring')!
  expect(firstGone(item(club, {}))).toBe(1)
  expect(firstGone(item(club, { rarity: 'Magic' }))).toBe(2)
  expect(firstGone(item(bases.get('Lesser Life Flask')!, { rarity: 'Magic' }))).toBe(2)
  expect(firstGone(item(club, { rarity: 'Rare' }))).toBe(3)
  expect(firstGone(item(bases.get('Lazuli Ring')!, {}))).toBe(4)
  expect(firstGone(item(ring, { rarity: 'Rare' }))).toBe(-1)
  for (const small of ['Orb of Transmutation', 'Scroll of Wisdom', 'Transmutation Shard']) {
    const one = item({ name: small, itemClass: 'Stackable Currency' }, { areaLevel: 80 })
    expect([small, firstGone(one)]).toEqual([small, 5])
  }
  // Somebody new still with this file, in the first areas, loses nothing.
  expect(
    hiddenBy(
      textAt(5),
      gear.filter(({ areaLevel }) => areaLevel < 28)
    )
  ).toEqual([])
})

it('never hides what the person said to keep, at any step nor under a strict filter', () => {
  for (const step of FILTER_STEPS) {
    const keep: readonly Keepable[] = ['Belts', 'Two Hand Maces', 'Stackable Currency']
    const kept = [
      ...gear.filter(({ itemClass }) => keep.some((one) => one === itemClass)),
      item({ name: 'Scroll of Wisdom', itemClass: 'Stackable Currency' }, { areaLevel: 82 })
    ]
    for (const under of [null, raisedAt(step, step)]) {
      expect(hiddenBy(textAt(step, { keep, under }), kept)).toEqual([])
    }
  }
})

it('writes only lines that the game takes, at every step and for builds of every kind', () => {
  const inTheGame = new Set(
    Object.values(fromTheGame.bases).flatMap((one) =>
      typeof one === 'string' ? one : one.map((each) => (typeof each === 'string' ? each : each[0]))
    )
  )
  for (const build of [buildOf([ARCHER, MACE]), buildOf([MACE]), buildOf([{}])]) {
    for (const step of FILTER_STEPS) {
      for (const level of [1, 33, 60, 100]) {
        const [, ...lines] = textAt(step, { build, level, keep: ['Rings', 'Bows'] }).split('\r\n')
        expect(doubtsIn(lines.join('\r\n'), (name) => inTheGame.has(name))).toEqual([])
      }
    }
  }
})

it('refuses to hide without the names, the rarity and the part of the game', () => {
  const says = ['Class == "Bows"', 'Rarity Normal', 'AreaLevel >= 65', 'BaseType == "Crude Bow"']
  const knows = (name: string): boolean => bases.has(name)
  expect(sureHide(says, knows)).toMatch(/^Hide\r\n/)
  for (const missing of says) {
    expect(
      sureHide(
        says.filter((line) => line !== missing),
        knows
      )
    ).toBeNull()
  }
  const instead = (at: number, line: string): string[] => says.with(at, line)
  expect(sureHide(instead(1, 'Rarity Normal Unique'), knows)).toBeNull()
  expect(sureHide(instead(3, 'BaseType == "No Such Bow"'), knows)).toBeNull()
  expect(sureHide(instead(0, 'Class == "Charms"'), knows)).toBeNull()
  expect(sureHide(instead(0, 'Class == "Stackable Currency"'), knows)).toBeNull()
  for (const doubt of ['ItemLevel >= 0', 'ItemLevel 80', 'Quality > 1', 'Sockets >= 9']) {
    expect(sureHide([...says, doubt], knows)).toBeNull()
  }
})

it('goes up the family one at a time, never past the moment nor past who is stricter', () => {
  const from = (own: number, raise: number, step: FilterStep): string =>
    raisedBase(family, family[own]!.id, raise, step).id.replace(/.*- (.*)\.filter/, '$1')
  expect(from(0, 1, 5)).toBe('1-REGULAR')
  expect(from(0, 9, 1)).toBe('1-REGULAR')
  expect(from(0, 9, 3)).toBe('2-SEMI-STRICT')
  expect(from(0, 9, 5)).toBe('4-VERY-STRICT')
  expect(from(5, 3, 5)).toBe('5-UBER-STRICT')
  expect(from(2, 1, 2)).toBe('2-SEMI-STRICT')
  const without = family.filter(({ name }) => !name.includes('1-REG'))
  expect(raisedBase(without, family[0]!.id, 2, 5)).toEqual({ id: family[0]!.id, raised: 0 })
  const lone = [{ id: 'Mine.filter', name: 'Mine' }, ...family]
  expect(raisedBase(lone, 'Mine.filter', 2, 5).raised).toBe(0)
  expect(raisedText(familyFile(0), 'Import "x.filter"\nHide', bases)).toBeNull()
})

it('knows the moment by the act and the level together, and nothing without a level', () => {
  const at = (level: number | null, act: number | null = null) => stepOfMoment(level, act)
  expect([1, 27, 31, 52, 53, 64, 65, 75, 85, 100].map((level) => at(level))).toEqual([
    0, 0, 1, 1, 2, 2, 3, 4, 5, 5
  ])
  expect(at(null, 7)).toBeNull()
  expect(at(66, 4)).toBe(1)
  expect(at(24, 3)).toBe(0)
  expect(at(62, 7)).toBe(3)
  // The log began late, and tells of an old act.
  expect(at(90, 2)).toBe(5)
})

it('keeps in sight what the own filter showed before it came to hide the rest', () => {
  const own = [
    'Show',
    '\tClass == "Vault Keys" "Charms"',
    'Show',
    '\tRarity Unique',
    'Show',
    '\tStackSize >= 5',
    '\tClass == "Stackable Currency"',
    'Hide',
    '\tAreaLevel >= 65',
    ...['Omen', 'Tablet', 'Relics', 'Waystones'].flatMap((one) => ['Show', `\tClass == "${one}"`])
  ]
  // The stricter one no longer shows them, and asks for larger piles.
  const stricter = ['Show', '\tStackSize >= 20', ...own.slice(6)]
  const text = raisedText(own.join('\r\n'), stricter.join('\r\n'), bases)!
  const hides = text.indexOf('Hide')
  for (const line of ['Class == "Vault Keys" "Charms"', 'Rarity Unique', 'StackSize >= 5']) {
    expect([line, text.includes(line) && text.indexOf(line) < hides]).toEqual([line, true])
  }
})

it('does not take the filter of another author for one of the family by its name', () => {
  const own = familyFile(0)
  expect(raisedText(own, familyFile(1), bases)).not.toBeNull()
  const others = 'Show\r\n\tClass == "Bows"\r\nHide\r\n\tRarity Normal\r\n\tClass == "Boots"\r\n'
  expect(raisedText(own, others, bases)).toBeNull()
})

it('calls no wand, staff, sceptre or quiver old or weak for the level it asks', () => {
  for (const name of ['Withered Wand', 'Ashen Staff', 'Rattling Sceptre', 'Broadhead Quiver']) {
    const base = bases.get(name)!
    const best = item(base, { itemLevel: 82, areaLevel: 82 })
    const rare = item(base, { rarity: 'Rare', areaLevel: 82 })
    for (const step of FILTER_STEPS) {
      const text = textAt(step, { build: buildOf([MACE]) })
      expect(hiddenBy(text, [best, rare])).toEqual([])
    }
  }
  // Of a kind the build uses, the oldest is not left behind.
  const quiver = item(bases.get('Fire Quiver')!, { areaLevel: 46, itemLevel: 46 })
  expect(hiddenBy(textAt(2), [quiver, { ...quiver, rarity: 'Magic' }])).toEqual([])
})

it.each(['Weapon 2', 'Weapon 1 Swap'])(
  'with a base it does not know in %s, cuts no weapon as not of the build',
  (slot) => {
    const text = textAt(3, { build: buildOf([{ ...MACE, [slot]: goal('Pretend Flail') }]) })
    const spear = item(bases.get('Ironhead Spear')!, { rarity: 'Rare', areaLevel: 82 })
    expect(hiddenBy(text, [spear])).toEqual([])
  }
)
