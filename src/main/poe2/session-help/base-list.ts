import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { SureClass } from './filter-rules'

/** Which of the three an armour gives. */
export type Defence = { readonly armour: boolean; readonly evasion: boolean; readonly es: boolean }

export type ItemBase = {
  readonly name: string
  /** The game's own word for its kind, as filters and copied items write it. */
  readonly itemClass: SureClass
  /** The level it asks for. */
  readonly level: number
  readonly defence: Defence | null
  /** Its damage by second or its defences, to compare with others of its kind; null when it has
   *  neither. */
  readonly worth: number | null
}

/** Only those a filter may name: see `SURE_CLASSES`. */
const CLASSES: Readonly<Record<string, SureClass>> = {
  Amulet: 'Amulets',
  Belt: 'Belts',
  'Body Armour': 'Body Armours',
  Boots: 'Boots',
  Bow: 'Bows',
  Buckler: 'Bucklers',
  Charm: 'Charms',
  'Crest Shield': 'Crest Shields',
  Crossbow: 'Crossbows',
  Dagger: 'Daggers',
  Focus: 'Foci',
  Gloves: 'Gloves',
  Helmet: 'Helmets',
  'One Hand Mace': 'One Hand Maces',
  'One Hand Sword': 'One Hand Swords',
  Quarterstaff: 'Quarterstaves',
  Quiver: 'Quivers',
  Ring: 'Rings',
  Sceptre: 'Sceptres',
  Spear: 'Spears',
  Staff: 'Staves',
  Talisman: 'Talismans',
  Targe: 'Targes',
  'Tower Shield': 'Tower Shields',
  Trap: 'Traps',
  'Two Hand Mace': 'Two Hand Maces',
  'Two Hand Sword': 'Two Hand Swords',
  Wand: 'Wands'
}

/** Never on the ground: the person makes them. One the game does not know stops a whole filter from
 *  loading, so what may not be there stays out. */
const MADE_BY_HAND = /^Rune(?:forged|mastered) /
/** Prizes of old events: they never fall. */
const PRIZE = /^\ttags = \{.*\bnot_for_sale = true/m

export function basesIn(lua: string): ItemBase[] {
  const blocks = lua.replaceAll('\r\n', '\n').split('\nitemBases[').slice(1)
  return blocks.flatMap((block) => {
    const text = (name: string): string | undefined =>
      new RegExp(`^\\t${name} = "([^"]+)",$`, 'm').exec(block)?.[1]
    const number = (name: string): number =>
      Number(new RegExp(`\\b${name} = ([\\d.]+)`).exec(block)?.[1] ?? 0)
    const [name, type] = [text('name'), text('type')]
    const itemClass =
      type === 'Flask'
        ? text('subType') === 'Life'
          ? 'Life Flasks'
          : 'Mana Flasks'
        : CLASSES[type ?? '']
    if (
      !name ||
      !itemClass ||
      MADE_BY_HAND.test(name) ||
      PRIZE.test(block) ||
      /^\thidden = true/m.test(block)
    ) {
      return []
    }
    const [armour, evasion, es] = [number('Armour'), number('Evasion'), number('EnergyShield')]
    const isArmour = /^\tarmour = /m.test(block) && armour + evasion + es > 0
    const hits =
      ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'].reduce(
        (sum, kind) => sum + number(`${kind}Min`) + number(`${kind}Max`),
        0
      ) / 2
    const worth = isArmour ? armour + evasion + es : hits * number('AttackRateBase')
    return [
      {
        name,
        itemClass,
        level: Number(/^\treq = \{[^}]*\blevel = (\d+)/m.exec(block)?.[1] ?? 0),
        defence: isArmour ? { armour: armour > 0, evasion: evasion > 0, es: es > 0 } : null,
        worth: worth > 0 ? worth : null
      }
    ]
  })
}

export type BaseList = ReadonlyMap<string, ItemBase>

/** Reads the lists that come with the engine, once. */
export function baseListReader(pobRoot: string): () => Promise<BaseList> {
  const folder = path.join(pobRoot, 'src', 'Data', 'Bases')
  const readAll = async (): Promise<BaseList> => {
    const names = (await readdir(folder)).filter((name) => name.endsWith('.lua'))
    const texts = await Promise.all(names.map((name) => readFile(path.join(folder, name), 'utf8')))
    return new Map(texts.flatMap(basesIn).map((base) => [base.name, base]))
  }
  let reading: Promise<BaseList> | null = null
  return () => {
    reading ??= readAll().catch((error: unknown) => {
      reading = null
      throw error
    })
    return reading
  }
}

const sameDefence = (one: Defence | null, other: Defence | null): boolean =>
  one?.armour === other?.armour && one?.evasion === other?.evasion && one?.es === other?.es

/** All that take the place of this one: the same class and the same defences. */
export const familyOf = (all: BaseList, base: ItemBase): readonly ItemBase[] =>
  [...all.values()].filter(
    ({ itemClass, defence }) => itemClass === base.itemClass && sameDefence(defence, base.defence)
  )
