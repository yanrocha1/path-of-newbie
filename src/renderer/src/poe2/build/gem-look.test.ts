import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, it } from 'vitest'
import { imageNamed } from '../shell/item-images'
import { gemImage, gemLook } from './gem-look'

const ROOT = path.resolve(import.meta.dirname, '../../../../..')
const LIST = path.join(ROOT, 'docs/path-of-newbie/GEMAS-SEM-ARTE.md')
const readLua = async (): Promise<string> =>
  readFile(path.join(ROOT, 'resources/pob-engine/pob/src/Data/Gems.lua'), 'utf8')

const written = (without: ReadonlyMap<string, string | null>): string => {
  const [borrowed, drawn] = [
    [...without].filter(([, from]) => from !== null),
    [...without].filter(([, from]) => from === null)
  ]
  return [
    '# Gemas sem arte própria',
    '',
    'Escrito pelo teste `src/renderer/src/poe2/build/gem-look.test.ts` com `POE2_WRITE_GEM_LIST=1`. Nenhuma fica sem desenho na tela.',
    '',
    `## Usam a arte do mesmo suporte em outro nível (${borrowed.length})`,
    '',
    'O app só tinha a arte de um dos níveis, e o nome ou o identificador deste é outro.',
    '',
    ...borrowed.map(([name, from]) => `- ${name}: arte de ${from}`),
    '',
    `## Usam o símbolo da cor da gema (${drawn.length})`,
    '',
    'O app não tem a arte de nenhum nível delas.',
    '',
    ...drawn.map(([name]) => `- ${name}`),
    ''
  ].join('\n')
}

it('has a picture or a symbol for every gem the app knows', async () => {
  const lua = await readLua()
  const names = [...lua.matchAll(/^\t\tname = "([^"\n]+)"/gm)].map(([, name = '']) => name)
  expect(names).toHaveLength(1249)
  const own = new Set<string>()
  const without = new Map<string, string | null>()
  for (const name of names) {
    const image = gemImage(name)
    if (image && imageNamed(name)) {
      own.add(name)
    } else {
      without.set(name, image?.replaceAll('_', ' ') ?? null)
    }
    expect(gemLook(name).about, name).toBeTruthy()
  }
  expect(own.size).toBe(12)
  expect(Object.fromEntries([...without].filter(([, from]) => from !== null))).toEqual({
    'Magnified Area I': 'Magnified Area II',
    'Prolonged Duration I': 'Prolonged Duration II',
    'Rapid Casting I': 'Rapid Casting II',
    'Shifting Rapid Casting': 'Rapid Casting II',
    'Second Wind I': 'Second Wind III',
    'Second Wind II': 'Second Wind III'
  })
  const list = written(new Map([...without].toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))
  if (process.env.POE2_WRITE_GEM_LIST) {
    await writeFile(LIST, list)
  }
  // Git may have written it with the line ends of Windows.
  expect((await readFile(LIST, 'utf8')).replaceAll('\r\n', '\n')).toBe(list)
})

it('finds a support written in another way, or at a level the lists do not have', () => {
  expect(gemImage('magnified  area 2')).toBe('Magnified_Area_II')
  expect(gemImage('Rapid Casting IV')).toBe('Rapid_Casting_II')
  expect(gemLook('Efficiency V').attribute).toBe(gemLook('Efficiency I').attribute)
  expect(gemLook('A gem of tomorrow').about).toBe('target')
})
