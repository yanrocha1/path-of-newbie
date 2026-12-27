import { beforeEach, expect, it } from 'vitest'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { isAtlasOpen, useAtlasData } from '../atlas/atlas-data'
import { useCampaign } from '../atlas/campaign'
import { tabHere, tabsShown } from './tabs'

beforeEach(() => {
  useAtlasData.setState({ atlas: null, pointsRead: false })
  useCampaign.setState({ answer: null })
})

const shown = (): string[] => tabsShown(isAtlasOpen()).map(({ id }) => id)

it('puts the Atlas in the place of the leveling only for who has its file and finished the campaign', () => {
  const without = ['playing', 'leveling', 'build', 'tree', 'shop', 'web', 'documents', 'builds']
  expect(shown()).toEqual(without)
  useAtlasData.setState({ atlas: madeUpAtlas(), pointsRead: false })
  expect(shown()).toEqual(without)
  useCampaign.setState({ answer: 'not-yet' })
  expect(shown()).toEqual(without)
  useCampaign.setState({ answer: 'done' })
  // It would be empty, and what they did in it would erase what is kept.
  expect(shown()).toEqual(without)
  useAtlasData.setState({ pointsRead: true })
  expect(shown()).toEqual([
    'playing',
    'atlas',
    'build',
    'tree',
    'shop',
    'web',
    'documents',
    'builds'
  ])
  useAtlasData.setState({ atlas: null })
  expect(shown()).toEqual(without)
})

it('never opens the Atlas in the campaign, and finds the campaign in the Atlas after it', () => {
  expect(tabHere('atlas', false)).toBe('playing')
  expect(tabHere('leveling', false)).toBe('leveling')
  expect(tabHere('leveling', true)).toBe('atlas')
  expect(tabHere('web', true)).toBe('web')
})
