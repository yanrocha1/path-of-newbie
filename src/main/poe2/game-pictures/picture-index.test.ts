import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { PictureKey } from '../../../shared/poe2/game-pictures'
import listed from '../../../../config/scripts/poe2/game-text/site-static-list.json'
import data from './data/pictures.json'
import { packAddress, PICTURE_ORIGIN, pictureAddress } from './picture-address'
import { addressOf, insteadOf } from './picture-index'

const fileOf = async (key: PictureKey): Promise<string | undefined> =>
  (await addressOf(key))?.split('/').at(-1)

it('has only whole addresses of the game’s site and of the pictures of the PoE2 Wiki', () => {
  const packed = [data.gem, data.base, data.unique, data.stack].flatMap((names) =>
    Object.values(names)
  )
  expect(packed.length).toBeGreaterThan(2500)
  for (const one of packed) {
    const address = pictureAddress(one)
    expect(address).toMatch(
      /^https:\/\/(?:web\.poecdn\.com\/gen\/image\/[\w-]+\/[0-9a-f]{10}\/[\w-]+|www\.poe2wiki\.net\/images\/[0-9a-f]\/[0-9a-f]{2}\/[\w%-]+)\.png$/
    )
    // One of the first Path of Exile says another realm, or none.
    if (address!.startsWith(PICTURE_ORIGIN)) {
      const what = address!.split('/')[5]!.replaceAll('-', '+').replaceAll('_', '/')
      expect(JSON.parse(atob(what))[2].realm).toBe('poe2')
    }
    expect(packAddress(address!)).toBe(one)
  }
})

it('writes an address exactly as the site does', async () => {
  expect(await addressOf('gem:Abiding Hex')).toBe(
    'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvR2Vtcy9OZXcvTmV3U3VwcG9ydC9Qb3dlckNoYXJnZXRvZ2l2ZUN1cnNlRHVyYXRpb25TdXBwb3J0R2VtIiwidyI6MSwiaCI6MSwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/419741324f/PowerChargetogiveCurseDurationSupportGem.png'
  )
  expect(await fileOf('unique:Ab Aeterno')).toBe('AbAeterno.png')
})

it('finds what comes in piles where the public list of the site has it', async () => {
  for (const { en, image } of listed) {
    expect(await addressOf(`stack:${en}`)).toBe(PICTURE_ORIGIN + image)
  }
  // The game may write the level apart. The tiers of a waystone do not share a drawing.
  expect(await addressOf('stack:Uncut Skill Gem')).toBe(
    await addressOf('stack:Uncut Skill Gem (Level 1)')
  )
  expect(await addressOf('stack:Waystone')).toBeNull()
})

it('finds a support by another level and by the id the game gives it', async () => {
  // The list has no address for these under their own names.
  expect(await addressOf('gem:Searing Flame III')).toBe(await addressOf('gem:Searing Flame I'))
  expect(await addressOf('gem:Shifting Rapid Casting')).toBe(
    await addressOf('gem:Rapid Casting II')
  )
  expect(await fileOf('gem:Living Lightning I')).toBe('LivingLightningSupportGem.png')
  expect(await addressOf('base:Runeforged Aegis Buckler')).toBe(
    await addressOf('base:Aegis Buckler')
  )
})

it.each([
  'gem:No Such Gem',
  'gem:constructor',
  'gem:__proto__',
  'unique:Fireball',
  'gem:https://web.poecdn.com/x.png'
] as const)('has nothing for %s', async (key) => {
  expect(await addressOf(key)).toBeNull()
})

it('shows a unique without a picture by its base, and nothing else by another', async () => {
  expect(await insteadOf('unique:Benevolence')).toBe('base:Commander Sword')
  expect(await insteadOf('unique:constructor')).toBeNull()
  expect(await insteadOf('gem:Benevolence' as PictureKey)).toBeNull()
})

it.each([
  'wiki a/ab/../../secret',
  'wiki a/ab/x%2Fy',
  'wiki a/ab/x%2e%2e',
  'wiki a/bb/Name',
  'wiki a/ab/Name.png?x=1',
  'wiki a/ab/deep/Name',
  'wiki /a/ab/Name',
  '419741324f 1x1 ../../secret.png',
  '419741324f 1x1 Gems/New?x=1',
  'https://example.com/a.png',
  '419741324f 9x1 Gems/New'
])('makes no address of %s', (packed) => {
  expect(pictureAddress(packed)).toBeNull()
})

it('opens no site to the small windows: a picture gets there only from main', () => {
  const page = readFileSync(path.resolve('src/renderer/glance.html'), 'utf8')
  expect(/img-src ([^;]+);/.exec(page)?.[1]).toBe("'self' data:")
})
