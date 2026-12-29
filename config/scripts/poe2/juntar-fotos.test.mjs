// The pictures found by hand go into the index again with each part that comes, and must erase nothing.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { basesOfUniques, pictureReport, withAlike, withFound } from './game-text/found-pictures.mjs'

const root = resolve(import.meta.dirname, '../../..')
const read = (file) => JSON.parse(readFileSync(resolve(root, file), 'utf8'))
const OFFICIAL =
  'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvR2Vtcy9OZXcvU2hhZG93QmxhZGVWb3J0ZXhHZW0iLCJ3IjoxLCJoIjoxLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/99ac9b97c7/ShadowBladeVortexGem.png'
const PACKED = '99ac9b97c7 1x1 Gems/New/ShadowBladeVortexGem'
const wiki = (file) => `https://www.poe2wiki.net/images/${file}.png`
const EMPTY = { source: 'a list', gem: {}, base: {}, unique: {} }

it('adds what is missing, keeps what is there and lets the game’s own site win', () => {
  const first = withFound(
    { ...EMPTY, gem: { Kept: 'old 1x1 One' } },
    { 'gem|Blade Vortex': wiki('a/ab/Blade_Vortex_skill_icon'), 'gem|Kept': wiki('a/ab/Other') }
  )
  expect(first.index.gem).toEqual({
    Kept: 'old 1x1 One',
    'Blade Vortex': 'wiki a/ab/Blade_Vortex_skill_icon'
  })
  // The next part of the file has the official one.
  const second = withFound(first.index, { 'gem|Blade Vortex': OFFICIAL })
  expect(second.index.gem['Blade Vortex']).toBe(PACKED)
  const third = withFound(second.index, {
    'gem|Blade Vortex': wiki('a/ab/Blade_Vortex_skill_icon')
  })
  expect(third).toEqual({ index: second.index, added: 0, refused: [] })
})

it('refuses what is of no known kind, or of neither site', () => {
  const { index, refused } = withFound(EMPTY, {
    'stack|Orb': wiki('a/ab/Orb'),
    'gem|': wiki('a/ab/Orb'),
    'gem|Far': 'https://example.com/images/a/ab/Orb.png',
    'gem|Old game': OFFICIAL.replace('InBvZTIifV0', 'InBvZTEifV0')
      .replace('cG9lMiJ9XQ', 'cG9lMSJ9XQ')
      .replace('cmVhbG0iOiJwb2UyIn1d', 'cmVhbG0iOiJwb2UxIn1d')
  })
  expect(refused).toEqual(['stack|Orb', 'gem|', 'gem|Far', 'gem|Old game'])
  expect(index).toEqual(EMPTY)
})

it('gives the same drawing to a base with a rune and to a support of another level', () => {
  const index = withAlike(
    { ...EMPTY, base: { Cap: 'wiki a/ab/Cap' }, gem: { 'Blood I': 'wiki a/ab/Blood' } },
    {
      bases: ['Cap', 'Runeforged Cap', 'Hat'],
      gems: ['Blood I', 'Blood II', 'Bloodhound'],
      levels: []
    }
  )
  expect(index.base).toEqual({ Cap: 'wiki a/ab/Cap', 'Runeforged Cap': 'wiki a/ab/Cap' })
  expect(index.gem).toEqual({ 'Blood I': 'wiki a/ab/Blood', 'Blood II': 'wiki a/ab/Blood' })
})

it('reads the base of a unique past its versions', () => {
  const text =
    'return {[[\nOne\nVersion: Pre 0.2.0\n{version:1}Old Cap\n{version:2}Cap\n]],[[\nTwo\nHat\nLevel: 2\n]]}'
  expect(basesOfUniques([text], ['Cap', 'Hat'])).toEqual({ One: 'Cap', Two: 'Hat' })
})

it('has in the index all that was found, and says in the lists what is missing', () => {
  const index = read('src/main/poe2/game-pictures/data/pictures.json')
  expect(withFound(index, read('docs/path-of-newbie/dados/fotos-achadas.json'))).toMatchObject({
    added: 0,
    refused: []
  })
  expect(index.uniqueBase.Benevolence).toBe('Commander Sword')
  const { text } = pictureReport(index, {
    names: read('src/shared/poe2/build/game-names.json'),
    types: read('src/shared/poe2/build/item-types.json'),
    stacks: 657
  })
  const written = readFileSync(resolve(root, 'docs/path-of-newbie/IMAGENS-DO-JOGO.md'), 'utf8')
  expect(written.replaceAll('\r\n', '\n')).toBe(text)
})
