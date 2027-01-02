import { expect, it } from 'vitest'
import { isOnWiki, wikiAddress } from './picture-address'
import { addressOf } from './picture-index'

it('finds the folder of a file as the wiki does', async () => {
  // The index has this one with the address the wiki itself gave.
  expect(await addressOf('unique:Bonemeld')).toBe(wikiAddress('Bonemeld_inventory_icon.png'))
  expect(await addressOf('wiki:Bonemeld_inventory_icon.png')).toBe(
    'https://www.poe2wiki.net/images/f/f2/Bonemeld_inventory_icon.png'
  )
})

it.each(['Breach.png', "Alpha's_Howl_inventory_icon.png", 'A,_b_(c).jpg', 'Breach.webp'])(
  'knows its own address of %s',
  (file) => {
    expect(isOnWiki(wikiAddress(file)!)).toBe(true)
  }
)

it.each([
  '../secret.png',
  'a/b.png',
  'A%2Fb.png',
  'A.b.png',
  'A.svg',
  'A.png?x=1',
  'A.png#x',
  'A b.png',
  '//example.com/a.png',
  '',
  `${'A'.repeat(200)}.png`
])('has no address for %s', async (file) => {
  expect(wikiAddress(file)).toBeNull()
  expect(await addressOf(`wiki:${file}`)).toBeNull()
})

it('takes no address with the wrong folder', () => {
  expect(isOnWiki('https://www.poe2wiki.net/images/a/ab/Breach.jpg')).toBe(false)
  expect(isOnWiki(wikiAddress('Breach.jpg')!.replace('www.', 'x.'))).toBe(false)
})
