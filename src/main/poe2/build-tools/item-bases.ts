import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { CopiedKind } from '../../../shared/poe2/copied-item'

/** One base as Path of Building lists it. */
export type ItemBase = {
  readonly name: string
  /** As the engine calls it: "Ring", "Two Hand Mace". */
  readonly type: string
  readonly kind: CopiedKind | null
  readonly level: number
  readonly needs: Readonly<Record<'str' | 'dex' | 'int', number>>
  /** What it has before any modifier, as "Armour 45". */
  readonly has: readonly string[]
  /** How many runes it takes; zero for none. */
  readonly runes: number
  readonly implicit: string
}
/** By the exact name. */
export type ItemBases = ReadonlyMap<string, ItemBase>

const KIND_OF_TYPE: Readonly<Record<string, CopiedKind>> = {
  Ring: 'ring',
  Amulet: 'amulet',
  Belt: 'belt',
  'Body Armour': 'body',
  Helmet: 'helmet',
  Gloves: 'gloves',
  Boots: 'boots',
  'Crest Shield': 'shield',
  Targe: 'shield',
  'Tower Shield': 'shield',
  Buckler: 'buckler',
  Focus: 'focus',
  Quiver: 'quiver',
  Wand: 'wand',
  Staff: 'staff',
  Quarterstaff: 'quarterstaff',
  Sceptre: 'sceptre',
  'One Hand Mace': 'mace',
  'Two Hand Mace': 'twoHandMace',
  'One Hand Axe': 'axe',
  'Two Hand Axe': 'twoHandAxe',
  'One Hand Sword': 'sword',
  'Two Hand Sword': 'twoHandSword',
  Bow: 'bow',
  Crossbow: 'crossbow',
  Spear: 'spear',
  Flail: 'flail',
  Claw: 'claw',
  Dagger: 'dagger',
  Talisman: 'talisman',
  Trap: 'trap',
  'Fishing Rod': 'fishingRod',
  Jewel: 'jewel',
  Charm: 'charm'
}

const SAID: Readonly<Record<string, string>> = {
  Armour: 'Armour',
  Evasion: 'Evasion',
  EnergyShield: 'Energy Shield',
  Ward: 'Ward',
  BlockChance: 'Block chance %',
  CritChanceBase: 'Critical hit chance %',
  AttackRateBase: 'Attacks per second'
}

function hasIn(body: string): readonly string[] {
  const [, listed = ''] = /^\t(?:armour|weapon) = \{([^\n]*)\}/m.exec(body) ?? []
  const values = new Map(
    [...listed.matchAll(/(\w+) = (-?[\d.]+)/g)].map(([, name = '', value = '']) => [name, value])
  )
  const damage = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'].flatMap((kind) =>
    values.has(`${kind}Max`)
      ? [`${kind} Damage ${values.get(`${kind}Min`) ?? 0} to ${values.get(`${kind}Max`)}`]
      : []
  )
  const spirit = /^\tspirit = (\d+)/m.exec(body)?.[1]
  return [
    ...damage,
    ...[...values].flatMap(([name, value]) =>
      Object.hasOwn(SAID, name) ? [`${SAID[name]} ${value}`] : []
    ),
    ...(spirit ? [`Spirit ${spirit}`] : [])
  ]
}

const ENTRY = /^itemBases\["[^"\n]+"\] = \{\n([\s\S]*?)^\}/gm

export function basesIn(lua: string): readonly ItemBase[] {
  return [...lua.replaceAll('\r\n', '\n').matchAll(ENTRY)].flatMap(([, body = '']) => {
    const field = (name: string): string =>
      new RegExp(String.raw`^\t${name} = "((?:[^"\\\n]|\\.)*)"`, 'm').exec(body)?.[1] ?? ''
    const asked = (what: string): number =>
      Number(new RegExp(String.raw`^\treq = \{[^\n]*\b${what} = (\d+)`, 'm').exec(body)?.[1] ?? 0)
    const name = field('name')
    const type = field('type')
    const flask = field('subType') === 'Mana' ? 'manaFlask' : 'lifeFlask'
    return name && type
      ? [
          {
            name,
            type: type === 'Flask' ? `${field('subType')} Flask` : type,
            kind: type === 'Flask' ? flask : (KIND_OF_TYPE[type] ?? null),
            level: asked('level'),
            needs: { str: asked('str'), dex: asked('dex'), int: asked('int') },
            has: hasIn(body),
            runes: Number(/^\tsocketLimit = (\d+)/m.exec(body)?.[1] ?? 0),
            implicit: field('implicit').replaceAll('\\n', ' / ')
          }
        ]
      : []
  })
}

export function itemBaseReader(pobRoot: string): () => Promise<ItemBases> {
  const folder = path.join(pobRoot, 'src', 'Data', 'Bases')
  const read = async (): Promise<ItemBases> => {
    const files = (await readdir(folder)).filter((name) => name.endsWith('.lua'))
    const all = await Promise.all(files.map((name) => readFile(path.join(folder, name), 'utf8')))
    return new Map(all.flatMap(basesIn).map((base) => [base.name, base]))
  }
  let reading: Promise<ItemBases> | null = null
  return () => {
    reading ??= read().catch((error: unknown) => {
      reading = null
      throw error
    })
    return reading
  }
}
