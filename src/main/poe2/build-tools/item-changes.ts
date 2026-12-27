import {
  fileSlot,
  savedSelection,
  type Poe2Build,
  type Poe2BuildItem
} from '../../../shared/poe2/build'
import { officialBase } from '../../../shared/poe2/build/game-names'
import { isPortugueseItem, itemAlone } from '../../../shared/poe2/copied-item'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import type { ItemSlot } from '../../../shared/poe2/highlight-targets'
import { placesFor } from '../../../shared/poe2/live'
import { parsePobItemText } from '../build/pob-item-parser'
import { itemInEnglish } from '../item-language'
import { steppedXml } from '../swap/step-xml'
import { plainItemText } from '../swap/swap-plan'
import { active, one } from '../swap/swap-xml'
import { applyEdits, attributeOf, childrenOf, setAttribute, xmlPlaces } from '../swap/xml-places'
import type { ItemBase, ItemBases } from './item-bases'
import { namesToAi, ToolRefused } from './tool-refused'

const SLOTS: Readonly<Record<string, ItemSlot>> = {
  weapon: 'weapon',
  weapon1: 'weapon',
  mainhand: 'weapon',
  weapon2: 'offhand',
  offhand: 'offhand',
  shield: 'offhand',
  focus: 'offhand',
  quiver: 'offhand',
  helmet: 'helmet',
  helm: 'helmet',
  body: 'body',
  bodyarmour: 'body',
  bodyarmor: 'body',
  chest: 'body',
  gloves: 'gloves',
  boots: 'boots',
  belt: 'belt',
  amulet: 'amulet',
  ring1: 'ring1',
  ring2: 'ring2',
  flask1: 'lifeFlask',
  lifeflask: 'lifeFlask',
  flask2: 'manaFlask',
  manaflask: 'manaFlask',
  charm1: 'charm1',
  charm2: 'charm2',
  charm3: 'charm3'
}

/** The engine's name of the place, with the weapon set the build uses. */
export function placeNamed(build: Poe2Build, written: string): string {
  const key = written.toLowerCase().replace(/[^a-z0-9]/g, '')
  const [, socket] = /^jewel(?:socket)?(\d{1,6})$/.exec(key) ?? []
  if (socket) {
    return `Jewel ${socket}`
  }
  const slot = Object.hasOwn(SLOTS, key) ? SLOTS[key] : undefined
  if (!slot) {
    throw new ToolRefused(
      key === 'ring' || key === 'charm' || key === 'flask'
        ? `Say which ${key}: "${key} 1" or "${key} 2".`
        : `There is no place "${written}". Use Weapon 1, Weapon 2, Helmet, Body Armour, Gloves, Boots, Belt, Amulet, Ring 1, Ring 2, Flask 1, Flask 2, Charm 1 to 3, or a jewel place from see_build.`
    )
  }
  return fileSlot(savedSelection(build), slot)
}

/** The item as the engine reads it, in the game's English. */
async function readItem(
  written: string,
  bases: ItemBases
): Promise<{ raw: string; item: Poe2BuildItem; base: ItemBase }> {
  let text = written
  if (isPortugueseItem(text)) {
    const { text: english, missed } = await itemInEnglish(itemAlone(text))
    if (missed.length > 0) {
      throw new ToolRefused(
        `These lines of the item have no sure English: ${namesToAi(missed)}. Leave them out and say so, or ask for the item in English.`
      )
    }
    text = english
  }
  const raw = plainItemText(text)
  const item = parsePobItemText('new', raw)
  const base = bases.get(officialBase(item.base) ?? '')
  if (item.rarity === 'UNKNOWN' || !base) {
    throw new ToolRefused(
      'That is not an item the engine knows. Give its whole text: "Rarity: Rare", then the name, the base (find_names can find it) and one modifier in each line.'
    )
  }
  return { raw, item, base }
}

export async function itemPut(
  xml: string,
  build: Poe2Build,
  place: string,
  written: string,
  bases: ItemBases
): Promise<{ readonly xml: string; readonly item: Poe2BuildItem }> {
  const { raw, item, base } = await readItem(written, bases)
  const isJewelPlace = place.startsWith('Jewel ')
  const places: readonly string[] = placesFor(base.kind)
  if (base.kind === 'jewel' ? !isJewelPlace : !places.includes(place)) {
    const where =
      base.kind === 'jewel'
        ? 'in a jewel place of the tree, such as see_build lists'
        : places.length > 0
          ? `in: ${places.join(', ')}`
          : 'in no place this app knows'
    throw new ToolRefused(`${base.name} (${base.type}) does not go in ${place}. It goes ${where}.`)
  }
  if (isJewelPlace) {
    const id = Number(place.slice('Jewel '.length))
    const spec = build.sets.trees[build.sets.activeTreeIndex - 1]
    if (!spec?.nodes.includes(id)) {
      throw new ToolRefused(`This build has no jewel place ${id}. see_build lists them.`)
    }
  }
  const { weaponSet } = savedSelection(build)
  const plan = { items: [{ slot: place, raw }], weaponSet }
  return { xml: steppedXml(xml, UNCHANGED_PLAN, plan, [], null), item }
}

/** Those places with nothing in them. */
export function itemsTaken(xml: string, places: readonly string[]): string {
  const root = xmlPlaces(xml)
  const items = one(root, 'Items')
  const set = items && (active(xml, items, 'ItemSet', 'activeItemSet') ?? items)
  const tree = one(root, 'Tree')
  const spec =
    tree && childrenOf(tree, 'Spec')[Number(attributeOf(xml, tree, 'activeSpec') ?? 1) - 1]
  const slots = childrenOf(set, 'Slot').filter((slot) =>
    places.includes(attributeOf(xml, slot, 'name') ?? '')
  )
  const sockets = childrenOf(spec && one(spec, 'Sockets'), 'Socket').filter((socket) =>
    places.includes(`Jewel ${attributeOf(xml, socket, 'nodeId')}`)
  )
  return applyEdits(
    xml,
    [...slots, ...sockets].map((place) => setAttribute(xml, place, 'itemId', '0'))
  )
}
