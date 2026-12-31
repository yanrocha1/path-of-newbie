import { expect, it } from 'vitest'
import { titleOfGuide } from './build'
import { cutAtWord } from './cut-at-word'

it('never breaks a word in half', () => {
  expect(cutAtWord('Bruxa do Brejo', 14)).toBe('Bruxa do Brejo')
  expect(cutAtWord('Bruxa do Brejo', 13)).toBe('Bruxa do')
  expect(cutAtWord('Bruxa do Brejo', 8)).toBe('Bruxa do')
  expect(cutAtWord('Bruxa do Brejo - Campanha', 17)).toBe('Bruxa do Brejo')
  expect(cutAtWord('Bruxa do Brejo', 9, '…')).toBe('Bruxa do…')
  expect(cutAtWord('Bruxadobrejo', 5)).toBe('Bruxa')
  const guide = 'cold-and-lightning-storm-sorceress-of-the-frozen-northern-mountains'
  expect(titleOfGuide(`site.gg/${guide}`)).toBe(
    'Cold and Lightning Storm Sorceress of the Frozen Northern'
  )
})
