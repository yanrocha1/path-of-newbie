import { expect, it } from 'vitest'
import { readTradeAd } from '../../../shared/poe2/trade-tools'
import realAd from '../../../shared/poe2/trade-tools/real-trade-ad.test-fixture.json'
import { offersFrom } from './set-problem'

it('counts what a real ad of the site gives and asks for', () => {
  const ad = readTradeAd(realAd)!
  const [offer] = offersFrom(new Map([['Gloves', [ad]]]), 70, () => 20)
  expect(offer).toMatchObject({
    place: 'Gloves',
    cost: 20,
    gives: { fire: 0, cold: 43, lightning: 37, spirit: 0 },
    asks: { strength: 0, dexterity: 48, intelligence: 48 }
  })
  expect(offersFrom(new Map([['Gloves', [ad]]]), 69, () => 20)).toEqual([])
})
