import { expect, it } from 'vitest'
import rewards from '../../../src/shared/poe2/build/campaign-rewards.json'
import { campaignRewards } from './generate-campaign-rewards.mjs'

it('has written what the engine of this repository has', () => {
  expect(campaignRewards()).toEqual(rewards)
  expect(rewards.marks.lightning).toEqual([44745, 49308])
  expect(rewards.marks.spirit).toEqual([7753, 14354, 46213, 55625])
  expect(rewards.most).toMatchObject({ lightning: 20, spirit: 110, str: 5 })
})
