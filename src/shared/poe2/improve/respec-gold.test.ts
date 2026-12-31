import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { goldFor, RESPEC_GOLD } from './respec-gold'

it('asks what the game does to give points back, and never guesses without the level', () => {
  const lua = readFileSync('resources/pob-engine/pob/src/Data/Misc.lua', 'utf8')
  const list = /goldRespecPrices = \{([^}]*)\}/.exec(lua)![1]!
  expect(RESPEC_GOLD).toEqual(list.match(/\d+/g)!.map(Number))
  expect(goldFor(17, 60)).toBe(26_350)
  expect(goldFor(1, 1)).toBe(15)
  expect(goldFor(2, 100)).toBe(20_258)
  expect([null, 0, 101].map((level) => goldFor(1, level))).toEqual([null, null, null])
})
