import { expect, it } from 'vitest'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { effectReader, runesIn, skillWordsIn } from './engine-effects'

it('reads each place of a rune apart, and not what bonding adds', () => {
  const lua = [
    'return {',
    '\t["Old Rune"] = {',
    '\t\t["weapon"] = {',
    '\t\t\t\ttype = "Rune",',
    '\t\t\t\t"Adds 7 to 11 Fire Damage",',
    '\t\t\t\ttradeHashes = { [709508406] = { "Adds 7 to 11 Fire Damage" },  },',
    '\t\t\t\tbonded = {',
    '\t\t\t\t\t"30% increased Ignite Magnitude",',
    '\t\t\t\t},',
    '\t\t\t\tlevelReq = 15,',
    '\t\t},',
    '\t\t["armour"] = {',
    '\t\t\t\ttype = "Rune",',
    '\t\t\t\t"+12% to Fire Resistance",',
    '\t\t\t\tlevelReq = 0,',
    '\t\t},',
    '\t},',
    '}'
  ].join('\r\n')
  expect(runesIn(lua)).toEqual([
    {
      name: 'Old Rune',
      type: 'Rune',
      place: 'weapon',
      level: 15,
      lines: ['Adds 7 to 11 Fire Damage']
    },
    {
      name: 'Old Rune',
      type: 'Rune',
      place: 'armour',
      level: 0,
      lines: ['+12% to Fire Resistance']
    }
  ])
})

it('gives the words of a skill, with their quotes', () => {
  const lua =
    'skills["OnePlayer"] = {\n\tname = "One",\n\tdescription = "Says \\"no\\"\\nTwice",\n}\n'
  expect([...skillWordsIn(lua)]).toEqual([['OnePlayer', 'Says "no" Twice']])
  const support = lua.replace(
    ',\n}',
    ',\n\tlevels = {\n\t\t[1] = { manaMultiplier = 20, },\n\t},\n}'
  )
  expect([...skillWordsIn(support)]).toEqual([
    ['OnePlayer', 'Says "no" Twice Mana cost of the skill: +20%.']
  ])
})

it('finds every rune of the engine that comes with the app', async () => {
  const runes = await effectReader(getPobEngineResourcePaths().pobRoot).runes()
  // Counted by hand in the file, without the 24 uses that only bonding gives something to.
  expect(runes.length).toBe(678)
})
