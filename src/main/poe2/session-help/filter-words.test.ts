import path from 'node:path'
import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { OWN_SLOTS, type OwnSlot } from '../../../shared/poe2/live'
import fromTheGame from '../item-language/data/portuguese.json'
import { baseListReader, type ItemBase } from './base-list'
import { doubtsIn, SURE_CLASSES } from './filter-rules'
import { filterText, simpleFilter } from './filter-text'
import { wantedPieces } from './wanted-pieces'

// Every word the app can write, against the names of the game's own files. They came by another way
// than the engine's lists, so a base renamed in only one of the two shows here.

const bases = await baseListReader(path.resolve('resources/pob-engine/pob'))()
const all = [...bases.values()]
/** Some have one name in Portuguese for two bases: then each comes with its class and its needs. */
const gameBases = new Set(
  Object.values(fromTheGame.bases).flatMap((one) =>
    typeof one === 'string' ? one : one.map((each) => (typeof each === 'string' ? each : each[0]))
  )
)
const gameClasses = new Set<string>(Object.values(fromTheGame.classes).flat())
const inTheGame = (name: string): boolean => gameBases.has(name)

const LEVELS = [null, 1, 4, 11, 16, 28, 45, 60, 65, 72, 85, 100]
const SLOTS: Readonly<Partial<Record<string, readonly OwnSlot[]>>> = {
  Amulets: ['Amulet'],
  Belts: ['Belt'],
  'Body Armours': ['Body Armour'],
  Boots: ['Boots'],
  Charms: ['Charm 1', 'Charm 2', 'Charm 3'],
  Gloves: ['Gloves'],
  Helmets: ['Helmet'],
  'Life Flasks': ['Flask 1'],
  'Mana Flasks': ['Flask 2'],
  Rings: ['Ring 1', 'Ring 2']
}
const WEAPONS: readonly OwnSlot[] = ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap']

/** Builds that together have every base of the list, as a rare one and as a unique one. */
function everyBuild(): Poe2Build[] {
  const waiting = new Map<OwnSlot, ItemBase[]>(OWN_SLOTS.map((slot) => [slot, []]))
  all.forEach((base, at) => {
    const slots = SLOTS[base.itemClass] ?? WEAPONS
    waiting.get(slots[at % slots.length]!)!.push(base)
  })
  const most = Math.max(...[...waiting.values()].map((some) => some.length))
  return Array.from({ length: most }, (_, at) =>
    ['RARE', 'UNIQUE'].map((rarity) => {
      const slots = Object.fromEntries(
        [...waiting].flatMap(([slot, some]) =>
          some[at] ? [[slot, { name: 'Dawn Song', base: some[at].name, rarity, lines: [] }]] : []
        )
      )
      return { sets: { items: [{ id: '1', slots }] } } as unknown as Poe2Build
    })
  ).flat()
}

const filterFor = (build: Poe2Build, level: number | null): string =>
  filterText(
    wantedPieces({ build, itemSetId: '1', level, worn: [], statuses: {}, bases }),
    null,
    bases
  )

it('names only classes and bases of the game', () => {
  expect(SURE_CLASSES.filter((name) => !gameClasses.has(name))).toEqual([])
  expect(all.filter(({ name }) => !inTheGame(name))).toEqual([])
  expect(all.length).toBeGreaterThan(900)
  // Each class the app knows how to look for has bases: a changed word in the lists would empty it.
  const withBases = new Set<string>(all.map(({ itemClass }) => itemClass))
  expect(SURE_CLASSES.filter((name) => !withBases.has(name))).toEqual(['Stackable Currency'])
})

it('writes nothing the game might refuse, for every base at every part of the game', () => {
  const builds = everyBuild()
  const named = new Set<string>()
  const doubts = new Set<string>()
  builds.forEach((build, at) => {
    // Each build at some of the levels: all of them together go through every level.
    for (const level of [LEVELS[at % LEVELS.length]!, LEVELS[(at + 5) % LEVELS.length]!]) {
      const text = filterFor(build, level)
      const [, ...lines] = text.split('\r\n')
      doubtsIn(lines.join('\r\n'), inTheGame).forEach((line) => doubts.add(line))
      for (const [, name] of text.matchAll(/"([^"]+)"/g)) {
        named.add(name!)
      }
    }
  })
  expect([...doubts]).toEqual([])
  // And nothing was left out on the way.
  expect(all.filter(({ name }) => !named.has(name))).toEqual([])
})

it('hides nothing, and says nothing at all of gems', () => {
  const texts = [simpleFilter(bases), ...everyBuild().map((build) => filterFor(build, 65))]
  expect(texts.filter((text) => /^\s*(?:Hide|Minimal|Continue)\b/m.test(text))).toEqual([])
  expect(texts.filter((text) => /"[^"]*Gems?"/.test(text))).toEqual([])
})
