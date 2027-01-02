import { expect, it } from 'vitest'
import {
  BENCH_PT,
  TRAIL_PT
} from '../../../../shared/poe2/documents/made-up-documents.fixture-data'
import { readDocument } from '../../../../shared/poe2/documents'
import { partInSight } from './DocumentMenu'
import { partsOf, partWord } from './page/page-parts'

const room = { top: 100, height: 600, left: 500 }

it('lights the part that crossed the line of reading, and the last one at the end', () => {
  // The line is at 310.
  expect(partInSight([700, 1400], room)).toBeNull()
  expect(partInSight([300, 1400], room)).toBe(0)
  expect(partInSight([-900, 309, 900], room)).toBe(1)
  expect(partInSight([-900, 320, 680], { ...room, left: 0 })).toBe(2)
})

it('gives every old page a menu, and never says in it what is hidden', () => {
  const t = (key: string): string => (key === 'docPart' ? 'Parte' : 'spoiler')
  const words = (text: string, spoilers: boolean): string[] =>
    partsOf(readDocument(text).page!, { spoilers }).map((part) => partWord(part, { t, spoilers }))
  expect(words(TRAIL_PT, false)).toEqual(['Trecho 1', 'Trecho 2', 'Parte'])
  expect(words(TRAIL_PT, true)).toEqual(['Trecho 1', 'Trecho 2', 'Trecho 3'])
  expect(words(BENCH_PT, false)).toHaveLength(5)
  expect(words('[pagina] A\n[aba] O ||Fim||\n- x\n[aba] B\n- y', false)[0]).toBe('O spoiler')
})
