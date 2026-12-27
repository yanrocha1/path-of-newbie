import path from 'node:path'
import { expect, it } from 'vitest'
import { baseListReader } from '../session-help/base-list'
import { readFilter, type GroundItem } from '../session-help/filter-reader.test-support'
import { movedTiers } from './moved-tiers'
import { neverHiding } from './never-hidden'
import { ownBlocksIn, withOwnBlocks } from './own-blocks'
import { LEVEL_NAMES, pretendFilter } from './pretend-project.test-support'
import { isLater, versionIn } from './versions'

const bases = await baseListReader(path.resolve('resources/pob-engine/pob'))()
const WORTH = new Map([
  ['Divine Orb', null],
  ['Desert Rune', null],
  ['Uncut Skill Gem', 19]
])
const item = (one: Partial<GroundItem>): GroundItem => ({
  itemClass: 'Stackable Currency',
  base: 'x',
  rarity: 'Normal',
  itemLevel: 80,
  areaLevel: 80,
  quality: 0,
  sockets: 0,
  ...one
})
const PRECIOUS: readonly GroundItem[] = [
  item({ base: 'Divine Orb' }),
  item({ base: 'Desert Rune', itemClass: 'Augment' }),
  item({ base: 'Uncut Skill Gem', itemClass: 'Uncut Skill Gems', itemLevel: 19 }),
  ...[...bases.values()].map(({ name, itemClass }) =>
    item({ base: name, itemClass, rarity: 'Unique' })
  ),
  item({ base: 'Something Of The Next League', itemClass: 'Something New' }),
  item({ base: 'Orb Of The Next League' })
]

it.each([
  ['a rule for all', 'Hide\r\n'],
  ['a whole kind, by a part of its name', 'Hide\r\n\tClass "Currency" "Augment" "Uncut"\r\n'],
  ['by parts of names', 'Hide\r\n\tBaseType "Orb" "Rune" "Gem" "Belt" "Bow"\r\n'],
  ['by exact names', 'Hide\r\n\tBaseType == "Divine Orb" "Desert Rune" "Heavy Belt"\r\n'],
  ['with uniques in it', 'Hide\r\n\tRarity <= Unique\r\n\tClass == "Belts" "Rings"\r\n'],
  ['of uniques only', 'Hide\r\n\tRarity Unique\r\n\tAreaLevel >= 60\r\n\tItemLevel >= 2\r\n'],
  ['with a rarity said twice', 'Hide\r\n\tRarity >= Rare\r\n\tRarity <= Unique\r\n'],
  ['that lets the game read on', 'Hide\r\n\tItemLevel >= 1\r\n\tContinue\r\n'],
  ['that lets it read on, by name', 'Hide\r\n\tBaseType "Rune" "Orb"\r\n\tContinue\r\n'],
  ['with a small gem in it', 'Hide\r\n\tBaseType "Uncut Skill Gem"\r\n\tItemLevel <= 20\r\n'],
  ['of small stacks', 'Hide\r\n\tClass "Currency"\r\n\tStackSize <= 3\r\n'],
  ['by a new command', 'Hide\r\n\tClass == "Stackable Currency"\r\n\tNewThing True\r\n'],
  ['of new kinds, by level', 'Hide\r\n\tClass "Bows" "Something"\r\n\tItemLevel >= 2\r\n'],
  ['with other spaces and a note', 'Hide  # all\n  BaseType   ==   "Divine Orb"  # why\n']
])('never lets a new rule hide what has value: %s', (_name, rule) => {
  for (const place of LEVEL_NAMES.keys()) {
    const text = `${rule}\r\n${pretendFilter('1.3.0', place)}`
    const shows = readFilter(neverHiding(text, WORTH))
    expect(PRECIOUS.filter((one) => !shows(one))).toEqual([])
  }
})

it('goes on hiding the rest: a strict one stays strict', () => {
  const shows = readFilter(neverHiding(pretendFilter('1.3.0', 5), WORTH))
  expect(shows(item({ base: 'Transmutation Shard' }))).toBe(false)
  expect(shows(item({ base: 'Stone Rune', itemClass: 'Augment' }))).toBe(false)
  expect(shows(item({ base: 'Uncut Skill Gem', itemClass: 'Gem', itemLevel: 5 }))).toBe(false)
  expect(shows(item({ base: 'Crude Bow', itemClass: 'Bows' }))).toBe(true)
  expect(shows(item({ base: 'Shortbow', itemClass: 'Bows' }))).toBe(false)
  const plain = 'Hide\r\n\tClass "Life Flasks" "Uncut Skill Gems"\r\n\tItemLevel <= 90\r\n'
  const still = readFilter(neverHiding(plain, WORTH))
  expect(still(item({ base: 'Lesser Life Flask', itemClass: 'Life Flasks' }))).toBe(false)
  expect(still(item({ base: 'x', itemClass: 'Uncut Skill Gems', itemLevel: 5 }))).toBe(false)
})

it('writes no word the filter did not have, but its own few', () => {
  const words = (text: string): Set<string> => new Set(text.match(/"[^"]*"|[^\s"]+/g))
  const before = pretendFilter('1.3.0', 6)
  const own = ['path-of-newbie', '36', 'Unique', '19', '>=', 'Show', 'SetFontSize', 'ItemLevel']
  const after = [...words(neverHiding(before, WORTH))]
  expect(after.filter((one) => !words(before).has(one) && !own.includes(one))).toEqual([])
})

it('tells what went up, down, away and came, with the marks or without them', () => {
  const [was, is] = [pretendFilter('1.2.0', 4), pretendFilter('1.3.0', 4)]
  const names = (all: ReturnType<typeof movedTiers>) =>
    all.map(({ kind, name, to }) => `${kind} ${name} ${to}`).toSorted()
  const expected = ['currency Regal Orb up', 'runes Desert Rune up', 'runes Tide Rune new']
  expect(names(movedTiers(was, is, bases))).toEqual(expected)
  expect(names(movedTiers(is, was, bases))).toEqual([
    'currency Regal Orb down',
    'runes Desert Rune down'
  ])
  expect(movedTiers(is, was, bases)).toContainEqual({
    kind: 'runes',
    name: 'Desert Rune',
    to: 'down',
    from: 'top',
    now: 'hidden'
  })
  const bare = (text: string): string => text.replace(/ # %D.*$/gm, '')
  expect(names(movedTiers(bare(was), bare(is), bases))).toEqual([
    'other Regal Orb up',
    'runes Desert Rune up',
    'runes Tide Rune new'
  ])
  expect(movedTiers(is, is, bases)).toEqual([])
})

const NEWER = pretendFilter('1.3.0', 1)
/** Somebody's own, with these lines before the block of these marks. */
const withMine = (before: string, ...lines: readonly string[]): string =>
  pretendFilter('1.2.0', 1).replace(before, `${lines.join('\r\n')}\r\n\r\n${before}`)

it('takes only the blocks that are surely of the person, each to its own place', () => {
  const top = ['# MEUS ITENS', 'Show', '\tBaseType == "Heavy Belt"', '', 'Show', '\tClass "Rings"']
  const middle = ['Hide # nao quero botas', '\tClass == "Boots"', '\tRarity Rare']
  const text = withMine('# [[0100]]', ...top).replace(
    'Show # %D1 $type->gems $tier->high !gems_high',
    `${middle.join('\r\n')}\r\n\r\nShow # %D1 $type->gems $tier->high !gems_high`
  )
  const own = ownBlocksIn(text, NEWER, bases)!
  expect(own.left).toEqual([])
  expect(own.sure.map(({ after }) => after)).toEqual([null, null, '$type->runes $tier->low'])
  const made = withOwnBlocks(NEWER, own)
  const at = (what: string): number => made.indexOf(what)
  expect(at('# MEUS ITENS')).toBeGreaterThan(0)
  expect(at('# MEUS ITENS')).toBeLessThan(at('$type->currency'))
  expect(at('# nao quero botas')).toBeGreaterThan(at('$type->runes $tier->low'))
  expect(at('# nao quero botas')).toBeLessThan(at('$type->gems $tier->high'))
  // Without them it is the new version, line by line.
  const mine = new Set([...top, ...middle])
  const rest = (all: string): string[] =>
    all.split('\r\n').filter((line) => line !== '' && !mine.has(line))
  expect(rest(made)).toEqual(rest(NEWER))
})

it.each([
  ['without a note', ['Show', '\tBaseType == "Heavy Belt"'], { why: 'no-note' }],
  [
    'only turned off by the author',
    ['#Show', '#\tClass "Rings"', 'Show', '\tClass "Rings"'],
    { why: 'no-note' }
  ],
  ['that fits everything', ['# tudo', 'Show', '\tSetFontSize 40'], { why: 'too-wide' }],
  [
    'with a base the game lost',
    ['# velho', 'Show', '\tBaseType == "Lost Base"'],
    { why: 'unknown-word', word: 'Lost Base' }
  ],
  [
    'with a command the game lost',
    ['# velho', 'Show', '\tLostCommand 3'],
    { why: 'unknown-word', word: 'LostCommand' }
  ]
])('leaves behind, and tells of, a block %s', (_name, lines, left) => {
  const own = ownBlocksIn(withMine('# [[0100]]', ...lines), NEWER, bases)!
  expect(own.sure).toEqual([])
  expect(own.left).toEqual([expect.objectContaining(left)])
})

it('leaves behind a block whose neighbour is not in the new version', () => {
  const text = withMine(
    'Show # %D1 $type->gems $tier->high !gems_high',
    '# minhas botas',
    'Hide',
    '\tClass == "Boots"'
  ).replace('$tier->low', '$tier->gone')
  expect(ownBlocksIn(text, NEWER, bases)).toMatchObject({ sure: [], left: [{ why: 'no-place' }] })
})

it('finds nothing of the person in the author’s own, nor judges a file without the marks', () => {
  expect(ownBlocksIn(pretendFilter('1.2.0', 1), NEWER, bases)).toEqual({ sure: [], left: [] })
  expect(ownBlocksIn('# mine\nShow\n\tClass "Rings"\n', NEWER, bases)).toBeNull()
})

it('knows a later version by its numbers', () => {
  const sorted = ['0.9', '0.9.1', '0.9.1a', '0.9.2', '0.10.0', '1.0.0']
  for (const [at, one] of sorted.entries()) {
    expect(sorted.filter((other) => isLater(one, other))).toEqual(sorted.slice(0, at))
  }
  for (const wrong of ['', 'latest', '../1.0', '1.0/..', '1.0.0.0.0', '1']) {
    expect(versionIn(wrong)).toBeNull()
  }
})
