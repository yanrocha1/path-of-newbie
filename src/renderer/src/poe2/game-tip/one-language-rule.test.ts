import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import {
  ENGLISH_WORDS,
  gameWords,
  mixedWords,
  type GameTranslation
} from '../../../../shared/poe2/game-language'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { gameTextsLanguage } from '../preferences/game-texts-language'
import { findPoints } from '../tree/find-points'
import { inGameWords } from '../tree/tree-words'
import { placePoints } from '../tree/tree-scene'

const read = <Of>(file: string): Of => JSON.parse(readFileSync(file, 'utf8'))
const data = read<GameTranslation>('src/renderer/src/poe2/game-tip/data/pt.json')
const tree = read<Poe2CompactTree>('resources/poe2-trees/1_0.json')
const portuguese = gameWords(data)
/** The game in English and the app in Portuguese. */
const words = mixedWords(ENGLISH_WORDS, gameWords(data, 'en'))

it('keeps names in the language of the game and says what things do in the language of the app', () => {
  expect(words.name('gems', 'Ice Nova')).toBe('Ice Nova')
  expect(words.name('words', 'Cold')).toBe('Cold')
  expect(words.point(30, 'Gathering Winds')).toBe('Gathering Winds')
  expect(words.about('Ice Nova', '')).toBe(portuguese.about('Ice Nova', ''))
  expect(words.line('+20 to maximum Life')).toBe('+20 de vida máxima')
  expect(words.line('Allocates Gathering Winds')).toBe('Atribui Gathering Winds')
  expect(portuguese.line('Allocates Gathering Winds')).toBe('Atribui Ventania Iminente')
  const other = mixedWords(portuguese, ENGLISH_WORDS)
  expect(other.point(30, 'Gathering Winds')).toBe('Ventania Iminente')
  expect(other.line('+20 to maximum Life')).toBe('+20 to maximum Life')
})

it('leaves whole in English what has no official translation', () => {
  expect(words.line('Nobody ever translated +20 to maximum Life')).toBe(
    'Nobody ever translated +20 to maximum Life'
  )
})

it('says the texts of the game in the language of the app until the person wants another', () => {
  const choices = { language: 'pt', gameLanguage: 'en' } as const
  expect(gameTextsLanguage({ ...choices, gameTexts: 'app' })).toBe('pt')
  expect(gameTextsLanguage({ ...choices, gameTexts: 'game' })).toBe('en')
})

it('finds a point of the tree in both languages, whichever is on the screen', () => {
  for (const shown of [ENGLISH_WORDS, words, portuguese]) {
    const scene = { points: placePoints(inGameWords(tree, shown), new Set(), null) }
    for (const asked of ['blackfire brew', 'infusão de fogo negro', '13% increased fire damage']) {
      const ids = findPoints(scene, asked, [ENGLISH_WORDS, portuguese]).map(({ node }) => node.id)
      expect(ids).toContain(143)
    }
  }
})
