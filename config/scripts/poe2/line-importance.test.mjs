import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import types from '../../../src/shared/poe2/build/item-types.json'
import facts from '../../../src/shared/poe2/trade/line-importance.json'
import { lineImportance } from '../../../src/shared/poe2/trade/line-importance'
import { readLine } from '../../../src/shared/poe2/trade/trade-stats'
import dagger from '../../../src/shared/poe2/trade/real-prices/dagger-engulf.json'
import { listOf, readLuaEntries, readLuaTable } from './game-text/lua-data.mjs'

const DATA = path.resolve(import.meta.dirname, '../../../resources/pob-engine/pob/src/Data')
const read = (file) => readFileSync(path.join(DATA, file), 'utf8').replaceAll('\r\n', '\n')
const kindOf = new Map(
  Object.entries(types).flatMap(([kind, names]) => names.map((name) => [name, kind]))
)
const bases = new Map()
for (const file of readdirSync(path.join(DATA, 'Bases'))) {
  for (const [, { name, tags }] of readLuaEntries(read(`Bases/${file}`), 'itemBases')) {
    if (kindOf.has(name)) {
      const kind = kindOf.get(name)
      bases.set(`${kind} ${Object.keys(tags).join(' ')}`, { kind, tags })
    }
  }
}

/** At the best it may come, as the game writes it: "+(50-59) to maximum Life" is "+59(50-59) to maximum Life". */
const asTheGame = (text) =>
  text
    .replace(/\{([^{}:]+):[^{}]*\}/g, '$1')
    .replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (range, _low, high) => `${high}${range}`)
const weigh = (text, kind, rest = {}) => {
  const { shape, numbers } = readLine(text)
  const value = numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
  return lineImportance({ shape, kind, value, ...rest })
}

const isOfBottles = (kind) => /Flask|charm/.test(kind)
function linesByKind(file, isWanted) {
  const lines = new Map()
  for (const mod of Object.values(readLuaTable(read(file)))) {
    for (const { kind, tags } of bases.values()) {
      const at = listOf(mod.weightKey).findIndex((key) => tags[key])
      // The tree of Genesis is a special set: its lines may weigh a lot without being judged one by one.
      const isOfTree = String(listOf(mod.weightKey)[at]).startsWith('genesis_tree')
      if (isWanted(kind) && !isOfTree && at !== -1 && listOf(mod.weightVal)[at] > 0) {
        const own = lines.get(kind) ?? new Set()
        lines.set(kind, own)
        listOf(mod).forEach((text) => text.split('\n').forEach((one) => own.add(asTheGame(one))))
      }
    }
  }
  return lines
}

describe('the weight of every line that may come on a piece', () => {
  it.each([
    ['ModItem.lua', (kind) => !isOfBottles(kind) && kind !== 'jewel', 29],
    ['ModJewel.lua', (kind) => kind === 'jewel', 1],
    ['ModFlask.lua', (kind) => kind.endsWith('Flask'), 2],
    ['ModCharm.lua', (kind) => kind === 'charm', 1]
  ])('has a judgement of its own for each of %s', (file, isWanted, kinds) => {
    const lines = linesByKind(file, isWanted)
    expect(lines.size).toBeGreaterThanOrEqual(kinds)
    const missing = [...lines].flatMap(([kind, own]) =>
      [...own].filter((line) => {
        const { worth, isKnown, isSpecial } = weigh(line, kind)
        return !(worth > 0 && isKnown) || isSpecial
      })
    )
    expect(missing).toEqual([])
  })

  it.each(['ModBloodmarked.lua', 'ModVeiled.lua', 'ModCorrupted.lua'])(
    'knows each of the special ones of %s',
    (file) => {
      const lines = linesByKind(file, () => true)
      expect(lines.size).toBeGreaterThan(15)
      const missing = [...lines].flatMap(([kind, own]) =>
        [...own].filter((line) => !(weigh(line, kind).worth > 0 && weigh(line, kind).isKnown))
      )
      expect(missing).toEqual([])
    }
  )

  it('knows what the site lists of maps and trials', () => {
    const missing = [
      ...facts.ofMaps.map((shape) => ['tablet', shape]),
      ...facts.ofMaps.map((shape) => ['waystone', shape]),
      ...facts.ofRelics.map((shape) => ['relic', `${shape} (relic)`])
    ].filter(([kind, shape]) => !lineImportance({ shape, kind, value: 1 }).isKnown)
    expect(missing).toEqual([])
  })

  it.each([...Object.keys(types), 'tablet', 'waystone', 'relic', null])(
    'never lets go of a line it does not know, on %s',
    (kind) => {
      expect(weigh('A line of tomorrow gives 7% of it', kind)).toMatchObject({
        isSpecial: true,
        isKnown: false,
        worth: 6
      })
    }
  )
})

describe('against the prices that were seen', () => {
  const line = (words) => dagger.item.split(/\r?\n/).find((one) => one.includes(words))
  const levels = weigh(line('Attack Skills'), 'dagger', { tier: 1 })

  it('keeps what made the price of the real dagger', () => {
    const engulf = weigh(line('Trigger Engulf').replace(' — Unscalable Value', ''), 'dagger', {
      tier: 1,
      isFractured: true
    })
    expect(engulf).toMatchObject({ isSpecial: true, isKnown: true, pays: 'alone' })
    expect(engulf.worth).toBeGreaterThanOrEqual(levels.worth)
    expect(weigh(line('Chaos damage'), 'dagger', { tier: 1 }).isSpecial).toBe(true)
    expect(weigh(line('Attack Speed'), 'dagger').worth).toBeGreaterThan(3)
    expect(weigh(line('Fire Damage'), 'dagger', { tier: 6, isFractured: true }).worth).toBeLessThan(
      1
    )
  })

  it('weighs a trigger by the skill it triggers', () => {
    expect(weigh('Trigger Toxic Pustule when you Poison an Enemy', 'dagger').worth).toBeLessThan(1)
    expect(
      weigh('Trigger Impaling Blade when you Heavy Stun an enemy', 'dagger').worth
    ).toBeLessThan(1)
  })

  it('does not take the best tier of a poor line for a good one', () => {
    const chaos = weigh('40(36-40)% increased Chaos Damage', 'ring', { tier: 1 })
    const remnants = weigh('Remnants you create have 11(11-15)% increased effect', 'ring')
    expect(chaos.worth).toBeLessThan(1.5)
    expect(remnants.worth).toBeGreaterThan(chaos.worth * 3)
    expect(remnants.isSpecial).toBe(true)
  })
})
