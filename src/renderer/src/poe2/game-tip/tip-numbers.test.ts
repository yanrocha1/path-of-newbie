import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import {
  ENGLISH_WORDS,
  gameWords,
  type GameTranslation
} from '../../../../shared/poe2/game-language'
import type { Poe2TreeNode } from '../../../../shared/poe2/tree'
import { textsIn } from '../i18n/texts'
import { pointName } from '../tree/tree-words'
import type { GemRecord } from './game-texts'
import { gemTip } from './gem-tip'
import { beltNumbers, itemNeeds, weaponNumbers } from './item-numbers'
import portuguese from './data/pt.json'
import { pointTip } from './point-tip'
import { placeTip } from './tip-place'
import { needsLine } from './tip-view'

const item = (quality: number, lines: readonly string[]): Poe2BuildItem => ({
  id: '1',
  name: 'Made Up',
  base: 'Made Up',
  rarity: 'RARE',
  itemLevel: null,
  levelReq: null,
  quality,
  corrupted: false,
  enchantLines: [],
  runeLines: [],
  implicitLines: [],
  explicitLines: lines,
  lines
})
const BOW = {
  weapon: { PhysicalMin: 19, PhysicalMax: 31, CritChanceBase: 5, AttackRateBase: 1.2 }
}

it('adds up a weapon as the game does', () => {
  const lines = [
    'Adds 9 to 17 Physical Damage',
    '62% increased Physical Damage',
    '14% increased Attack Speed',
    '+1.5% to Critical Hit Chance',
    'Adds 7 to 11 Fire Damage',
    'Adds 1 to 2 Cold Damage to Attacks'
  ]
  expect(weaponNumbers(item(20, lines), BOW)).toEqual({
    damage: [
      { kind: 'Physical', range: [54, 93], altered: true },
      { kind: 'Fire', range: [7, 11], altered: true }
    ],
    crit: { value: 6.5, altered: true },
    rate: { value: 1.37, altered: true },
    reload: null
  })
})

it('knows no number from a line that leaves it open', () => {
  const numbers = weaponNumbers(item(0, ['(40-60)% increased Physical Damage']), BOW)
  expect(numbers?.damage).toEqual([{ kind: 'Physical', range: null, altered: true }])
  expect(numbers?.rate).toEqual({ value: 1.2, altered: false })
})

it('takes the word of a weapon that says its own damage or critical chance', () => {
  const lines = ['No Physical Damage', "This Weapon's Critical Hit Chance is 100%"]
  expect(weaponNumbers(item(20, lines), BOW)).toMatchObject({
    damage: [],
    crit: { value: 100, altered: true }
  })
})

it('asks for what the lines of the item add to its base', () => {
  const record = { req: { level: 60, str: 89 } }
  const lines = ['+150 Strength Requirement', '+20 Dexterity Requirement']
  expect(itemNeeds(item(0, lines), record)).toEqual({ level: 60, str: 239, dex: 20, int: 0 })
  const half = ['50% increased Strength Requirement']
  expect(itemNeeds(item(0, half), record).str).toBe(133)
})

it('adds up a flask', () => {
  const flask = { flask: { life: 920, duration: 3, chargesUsed: 10, chargesMax: 75 } }
  const lines = ['35% increased Amount Recovered', '18% reduced Charges per use']
  expect(beltNumbers(item(10, lines), flask)).toMatchObject({
    life: { value: 1366 },
    used: { value: 8 },
    most: { value: 75, altered: false }
  })
  const both = ['44% increased Amount Recovered', '88% increased Life Recovered']
  expect(beltNumbers(item(0, both), flask)?.life).toEqual({ value: 2134, altered: true })
})

it("reads a gem at its own level, with its quality's numbers told apart", () => {
  const gem: GemRecord = {
    type: 'Spell',
    req: [0, 0, 100],
    best: 20,
    level: [1, 30],
    parts: [
      {
        damage: [1, 1.5],
        lines: [
          ['Chains {0} times', [5, 6]],
          ['Lasts {0} second', 1],
          ['{0}% to Resistance', ['+9', '+10']]
        ],
        quality: {
          more: [
            ['Chains {0} times', [1, 2]],
            ['Lasts {0} seconds', [null, 0.5]],
            ['{0}% to Resistance', 6]
          ],
          instead: { 'Lasts {0} seconds': ['Lasts {0} second'] },
          lines: [['{0}% more Range', [3, 4]]]
        }
      }
    ]
  }
  const view = gemTip(
    { kind: 'gem', name: 'Pretend', level: 2, quality: 2 },
    {
      ...textsIn('en'),
      words: ENGLISH_WORDS,
      bases: {},
      gems: { Pretend: gem },
      prices: { is: 'off' },
      person: { level: 12, str: null, dex: null, int: 200 }
    }
  )
  const lines = view.sections.flat()
  expect(lines).toContainEqual({ kind: 'text', text: 'Chains 8 times', altered: ['8'] })
  expect(lines).toContainEqual({ kind: 'text', text: 'Lasts 1.5 seconds', altered: ['1.5'] })
  expect(lines).toContainEqual({ kind: 'text', text: '+16% to Resistance', altered: ['+16'] })
  expect(lines).toContainEqual({ kind: 'text', text: '4% more Range', altered: ['4'] })
  expect(lines).toContainEqual({ kind: 'fact', label: 'Damage', value: '150% of the weapon' })
  expect(lines).toContainEqual({
    kind: 'needs',
    needs: [
      { text: 'level 30', isShort: true },
      { text: '55 Intelligence', isShort: false }
    ]
  })
})

it('says the whole number of a real gem with quality once, as Path of Building does', () => {
  const file = path.join(import.meta.dirname, 'data/gems.json')
  const { gems } = JSON.parse(readFileSync(file, 'utf8')) as { gems: Record<string, GemRecord> }
  const linesOf = (name: string): readonly unknown[] =>
    gemTip(
      { kind: 'gem', name, level: 20, quality: 20 },
      {
        ...textsIn('en'),
        words: ENGLISH_WORDS,
        bases: {},
        gems,
        prices: { is: 'off' },
        person: { level: null, str: null, dex: null, int: null }
      }
    ).sections.flat()
  const corpses = linesOf('Feast of Flesh').filter((line) => /Corpses"/.test(JSON.stringify(line)))
  expect(corpses).toEqual([{ kind: 'text', text: 'Consumes up to 8 Corpses', altered: ['8'] }])
  // An attack takes the time of its weapon.
  expect(gems.Boneshatter?.cast).toBeUndefined()
})

it.each([
  [1440, 900, 320, 480],
  [390, 844, 370, 700],
  [390, 844, 230, 160]
])('stays in a %i×%i window without covering the piece', (width, height, wide, tall) => {
  for (let left = 0; left <= width - 60; left += 30) {
    for (let top = 0; top <= height - 60; top += 30) {
      const about = { left, top, right: left + 60, bottom: top + 60 }
      const place = placeTip(about, { width: wide, height: tall }, { width, height })
      const end = place.top + Math.min(tall, place.maxHeight)
      expect(place.left >= 8 && place.top >= 8).toBe(true)
      expect(place.left + wide <= width - 8 && end <= height - 8).toBe(true)
      const isApart =
        place.left >= about.right ||
        place.left + wide <= about.left ||
        place.top >= about.bottom ||
        end <= about.top
      expect(isApart).toBe(true)
    }
  }
})

it('calls a worn piece short only when the engine does, for the build may ask less of it', () => {
  const shortOf = (worn: boolean, short: readonly ('str' | 'dex' | 'int')[]): readonly unknown[] =>
    needsLine(
      { int: 100 },
      {
        ...textsIn('en'),
        words: ENGLISH_WORDS,
        bases: {},
        gems: {},
        prices: { is: 'off' },
        person: { level: 90, str: 10, dex: 10, int: 95, short }
      },
      worn
    ).flatMap((line) => (line.kind === 'needs' ? line.needs.map(({ isShort }) => isShort) : []))
  expect(shortOf(true, [])).toEqual([false])
  expect(shortOf(true, ['int'])).toEqual([true])
  expect(shortOf(false, [])).toEqual([true])
})

it('says how much is missing, only when no way of placing the free points reaches it', () => {
  const needs = (most: number, mine = false): unknown =>
    needsLine(
      { int: 100 },
      {
        ...textsIn('en'),
        words: ENGLISH_WORDS,
        bases: {},
        gems: {},
        prices: { is: 'off' },
        person: { level: 90, str: 10, dex: 10, int: 60, most: { str: 10, dex: 10, int: most } }
      },
      false,
      mine
    )
  const line = { text: '100 Intelligence', isShort: false }
  expect(needs(100)).toEqual([{ kind: 'needs', needs: [line] }])
  expect(needs(85)).toEqual([{ kind: 'needs', needs: [{ ...line, isShort: true, by: 15 }] }])
  // The person has it on: the game already found that they can.
  expect(needs(85, true)).toEqual([{ kind: 'needs', needs: [line] }])
})

it('names a start by the classes of the game, not by the old ones of the data', () => {
  const node = { id: 50986, x: 0, y: 0, stats: [], edges: [] }
  const start = { ...node, kind: 'class-start', name: 'DUELIST' } as const
  expect(pointName(start, ENGLISH_WORDS)).toBe('Mercenary')
  expect(pointName({ ...node, kind: 'small', name: 'DUELIST' }, ENGLISH_WORDS)).toBe('DUELIST')
})

it('says only what the attribute of the build gives, in the words of the game', () => {
  const node = {
    id: 1,
    name: 'Attribute',
    kind: 'small',
    stats: ['+5 to any Attribute'],
    x: 0,
    y: 0,
    edges: []
  } as const satisfies Poe2TreeNode
  const linesFor = (
    attribute: 'int' | null | undefined,
    marked = true,
    language: 'pt' | 'en' = 'en'
  ) =>
    pointTip(
      { kind: 'point', node, marked, attribute, state: 'here' },
      {
        t: textsIn(language).t,
        words:
          language === 'en' ? ENGLISH_WORDS : gameWords(portuguese as unknown as GameTranslation)
      }
    ).sections.flat()
  const chosen = { kind: 'text', text: '+5 to Intelligence', look: 'int' }
  const here = { kind: 'text', text: 'here', look: 'muted' }
  expect(linesFor('int')).toEqual([chosen, here])
  expect(linesFor('int', false)).toEqual([chosen, here])
  expect(linesFor('int', true, 'pt')).toEqual([{ ...chosen, text: '+5 à Inteligência' }, here])
  expect(linesFor(null)).toMatchObject([{}, { look: 'muted' }, here])
  expect(JSON.stringify(linesFor(null))).not.toMatch(/warning|file|numbers/)
  // No build speaks of it: there is nothing to say of one.
  expect(linesFor(undefined)).toHaveLength(2)
})
