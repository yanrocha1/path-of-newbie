import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { isFixedUnique } from './fixed-unique'
import { readUniqueRolls } from './unique-rolls'

const FOLDER = join(__dirname, '../../../../resources/pob-engine/pob/src/Data/Uniques')
const uniques = readUniqueRolls(
  readdirSync(FOLDER)
    .filter((name) => name.endsWith('.lua'))
    .map((name) => readFileSync(join(FOLDER, name), 'utf8'))
)
const boots = (name: string, base: string, ...more: readonly string[]): string =>
  [
    'Item Class: Boots',
    'Rarity: Unique',
    name,
    base,
    '--------',
    'Item Level: 70',
    '--------',
    '40% increased Movement Speed',
    ...more
  ].join('\n')

it('knows the uniques that are all the same from those that vary, by the lists of the app', () => {
  const same = ['Seven-League Step', 'Featherweight Boots'] as const
  expect(isFixedUnique(uniques, boots(...same))).toBe(true)
  expect(isFixedUnique(uniques, boots(...same, '--------', 'Corrupted'))).toBe(false)
  expect(isFixedUnique(uniques, boots(...same, '--------', 'Sanctified'))).toBe(false)
  expect(isFixedUnique(uniques, boots('Wanderlust', 'Wrapped Sandals'))).toBe(false)
  expect(isFixedUnique(uniques, boots('Pretend Step', 'Wrapped Sandals'))).toBe(false)
})
