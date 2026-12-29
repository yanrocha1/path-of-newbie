import { expect, it } from 'vitest'
import { itemTextIn } from './item-text'

it('gives the whole text of that item, with its signs, and nothing of its marks', () => {
  const xml = `<PathOfBuilding2><Items activeItemSet="1">
    <Item id="1">Rarity: RARE
Other
Bone Wand</Item>
    <Item id="12">
Rarity: UNIQUE
Hrimnor&apos;s &amp; Son
Attuned Wand
{range:0.5}(10-20)% increased Damage
<ModRange range="0.5" id="1"/></Item>
  </Items></PathOfBuilding2>`
  expect(itemTextIn(xml, '12')).toBe(
    "Rarity: UNIQUE\nHrimnor's & Son\nAttuned Wand\n{range:0.5}(10-20)% increased Damage"
  )
  expect(itemTextIn(xml, '2')).toBeNull()
})
