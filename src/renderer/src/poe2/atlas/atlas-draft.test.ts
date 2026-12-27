import { expect, it } from 'vitest'
import {
  atlasWithin,
  linkedPoints,
  pointsUsed,
  type AtlasText
} from '../../../../shared/poe2/atlas'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { toggledDraft, writtenName, type AtlasDraft } from './atlas-draft'

const [tree] = atlasWithin(madeUpAtlas(), false)
const draft = (...steps: number[]): AtlasDraft => ({ name: null, steps })
const arm = (which: number, places: number): number[] =>
  Array.from({ length: places }, (_, index) => which * 100 + index + 1)

it('takes out one point and keeps the ones the placed points hold', () => {
  expect(toggledDraft(tree!, draft(202, 203, 204), 204, [201])).toEqual(draft(202, 203))
  expect(toggledDraft(tree!, draft(202, 203, 204), 203, [201])).toEqual(draft(202))
})

it('begins on the placed points', () => {
  expect(toggledDraft(tree!, draft(), 203, [201])).toEqual(draft(202, 203))
})

it('never goes past the total with the placed points, and says how many are missing', () => {
  const placed = [...arm(1, 6), ...arm(2, 6)]
  const full = toggledDraft(tree!, draft(), 304, placed)
  expect(full.steps).toEqual([301, 302, 303, 304])
  expect(pointsUsed(tree!, [...placed, ...full.steps])).toBe(16)
  expect(toggledDraft(tree!, full, 306, placed)).toEqual({
    ...full,
    refused: { why: 'points', short: 2 }
  })
})

it('says why a touched point does not enter', () => {
  expect(toggledDraft(tree!, draft(), 101, [101]).refused).toEqual({ why: 'placed' })
  expect(toggledDraft(tree!, draft(), 7777, []).refused).toEqual({ why: 'path' })
})

it('opens a route whose placed start was taken out with its way again', () => {
  expect(linkedPoints(tree!, [202, 203], [])).toEqual([201, 202, 203])
})

const SECRET: AtlasText = { text: 'Secret Boss farm', neutral: 'Test route' }

/** Each text the field had, from the plan's hidden name on. */
const typed = (texts: readonly string[], spoilers = true): AtlasText | null =>
  texts.reduce<AtlasText | null>(
    (name, text) => writtenName(text, name ?? SECRET, SECRET, spoilers),
    null
  )
const letters = (text: string): string[] => Array.from(text, (_, index) => text.slice(0, index + 1))

it('keeps the name the person wrote in place of a hidden one', () => {
  for (const own of ['Minha rota', 'Só mapas calmos', 'Secar o rio', 'f']) {
    // The whole field selected and written over, letter by letter or pasted; or emptied before.
    expect(typed(letters(own)), own).toEqual({ text: own, safe: true })
    expect(typed([own]), own).toEqual({ text: own, safe: true })
    expect(typed(['', ...letters(own)]), own).toEqual({ text: own, safe: true })
  }
})

it('hides with the spoilers what still has a piece of the hidden name', () => {
  for (const texts of [
    ['Secret Boss farms'],
    ['Secret Boss far', 'Secret Boss', 'Secret'],
    ['ecret Boss farm', 'oss farm'],
    ['Minha Secret Boss farm', 'Minha Boss'],
    // Undone, or written again.
    ['Minha rota', 'Secret Boss farm'],
    ['Minha rota', 'Minha rota BÓSS']
  ]) {
    expect(typed(texts), texts.join(' > ')).toEqual({ text: texts.at(-1) })
  }
})

it('takes what is written without the spoilers as the person own words', () => {
  // Only the neutral words were there to write over.
  expect(typed(['Test route 2', 'Test farm'], false)).toEqual({ text: 'Test farm', safe: true })
  expect(typed(['Mine', 'Secret Boss farm'], false)).toEqual({ text: 'Secret Boss farm' })
  const mine: AtlasText = { text: 'Mine', safe: true }
  expect(writtenName('Mine 2', mine, mine, true)).toEqual({ text: 'Mine 2', safe: true })
  expect(writtenName('Mine', null, undefined, true)).toEqual({ text: 'Mine', safe: true })
})
