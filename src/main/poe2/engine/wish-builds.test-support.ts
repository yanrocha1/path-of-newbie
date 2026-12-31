import { readFileSync } from 'node:fs'
import { getCompactTreeJsonPath } from './pob-engine-paths'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'

export type Piece = readonly [slot: string, base: string, ...mods: string[]]

/** Points that touch one another, from the beginning of a class. */
export function walk(start: number, count: number): readonly number[] {
  const tree = JSON.parse(readFileSync(getCompactTreeJsonPath('1_0'), 'utf8')) as Poe2CompactTree
  const found = new Set([start])
  for (const id of found) {
    for (const next of tree.nodes[id]?.edges ?? []) {
      const node = tree.nodes[next]
      if (found.size < count && node && !node.ascendancy && node.kind !== 'class-start') {
        found.add(next)
      }
    }
  }
  return [...found]
}

export const gem = (name: string, id: string, level: number, folder = 'Gems'): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/${folder}/SkillGem${id}" variantId="${id}" level="${level}" quality="0" enabled="true" enableGlobal1="true" count="1"/>`

export function buildXml(of: {
  readonly level: number
  readonly character: string
  readonly spec: string
  readonly nodes: readonly number[]
  readonly gem: string
  readonly pieces: readonly Piece[]
  /** What the file says the campaign already took from the resistances; by default all of it. */
  readonly penalty?: number
}): string {
  const items = of.pieces.map(([, base, ...mods], at) => {
    const [first, ...rest] = mods
    const rarity = first === undefined ? 'NORMAL' : first === 'UNIQUE' ? 'UNIQUE' : 'RARE'
    const lines = rarity === 'UNIQUE' ? rest : mods
    const title = rarity === 'NORMAL' ? '' : rarity === 'UNIQUE' ? `${lines[0]}\n` : 'Test Piece\n'
    const own = rarity === 'UNIQUE' ? lines.slice(1) : lines
    return `<Item id="${at + 1}">Rarity: ${rarity}\n${title}${base}\nImplicits: 0\n${own.join('\n')}</Item>`
  })
  const slots = of.pieces.map(([slot], at) => `<Slot name="${slot}" itemId="${at + 1}"/>`)
  const config =
    of.penalty === undefined
      ? ''
      : `\n  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"><Input name="resistancePenalty" number="${-of.penalty}"/></ConfigSet></Config>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="${of.level}" targetVersion="0_1" ${of.character} mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" ${of.spec} nodes="${of.nodes.join(',')}"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1">${of.gem}</Skill></SkillSet></Skills>
  <Items activeItemSet="1">${items.join('\n')}<ItemSet id="1">${slots.join('')}</ItemSet></Items>${config}
</PathOfBuilding2>`
}

/** The same worn by whoever plays any of these: an open resistance, and room on every piece. */
export const COMMON: readonly Piece[] = [
  ['Helmet', 'Rusted Greathelm', '+30 to maximum Life'],
  ['Body Armour', 'Leather Vest', '+40 to maximum Life', '+20% to Fire Resistance'],
  ['Gloves', 'Suede Bracers', '+15% to Cold Resistance'],
  ['Boots', 'Rawhide Boots', '10% increased Movement Speed'],
  ['Belt', 'Rawhide Belt', '+18 to maximum Life'],
  ['Amulet', 'Crimson Amulet', '+10 to maximum Life'],
  ['Ring 1', 'Iron Ring', '+11% to Fire Resistance'],
  ['Ring 2', 'Ruby Ring']
]
export const BOW_RANGER = buildXml({
  level: 60,
  character: 'className="Ranger" ascendClassName="None"',
  spec: 'classId="2" ascendClassId="0"',
  nodes: walk(50459, 40),
  gem: gem('Lightning Arrow', 'LightningArrow', 12),
  pieces: [['Weapon 1', 'Composite Bow', '45% increased Physical Damage'], ...COMMON]
})
export const SPARK_WITCH = buildXml({
  level: 60,
  character: 'className="Witch" ascendClassName="None"',
  spec: 'classId="1" ascendClassId="0"',
  nodes: walk(54447, 40),
  gem: gem('Spark', 'Spark', 12),
  pieces: [['Weapon 1', 'Withered Wand', '30% increased Spell Damage'], ...COMMON]
})
export const SNIPER_WITCH = buildXml({
  level: 60,
  character: 'className="Witch" ascendClassName="None"',
  spec: 'classId="1" ascendClassId="0"',
  nodes: walk(54447, 40),
  gem: gem('Skeletal Sniper', 'SkeletalSniper', 12),
  pieces: COMMON
})
/** A skill the engine never heard of. */
export const UNKNOWN_SKILL = buildXml({
  level: 60,
  character: 'className="Witch" ascendClassName="None"',
  spec: 'classId="1" ascendClassId="0"',
  nodes: walk(54447, 40),
  gem: gem('Arrow Never Made', 'ArrowNeverMade', 12),
  pieces: COMMON
})

/** The quality of its gem gives a good part of its damage. */
export const HAMMER_WARRIOR = buildXml({
  level: 60,
  character: 'className="Warrior" ascendClassName="None"',
  spec: 'classId="6" ascendClassId="0"',
  nodes: walk(47175, 40),
  gem: gem('Boneshatter', 'Boneshatter', 12),
  pieces: [['Weapon 1', 'Slim Mace', '45% increased Physical Damage'], ...COMMON]
})
/** A big point of the tree is worth the way to it. */
export const FIREBALL_WITCH = buildXml({
  level: 60,
  character: 'className="Witch" ascendClassName="None"',
  spec: 'classId="1" ascendClassId="0"',
  nodes: walk(54447, 40),
  gem: gem('Fireball', 'Fireball', 12, 'Gem'),
  pieces: [['Weapon 1', 'Withered Wand', '30% increased Spell Damage'], ...COMMON]
})
/** Nine points still to spend, and others in places that do nothing for the skill. */
export const POISON_RANGER = buildXml({
  level: 60,
  character: 'className="Ranger" ascendClassName="None"',
  spec: 'classId="2" ascendClassId="0"',
  nodes: walk(50459, 50),
  gem: gem('Poisonburst Arrow', 'PoisonBurstArrow', 12, 'Gem'),
  pieces: [['Weapon 1', 'Composite Bow', '45% increased Physical Damage'], ...COMMON]
})

/** A spell with the rings and the part of the campaign the test says. */
export const witchWearing = (
  of: { readonly level: number; readonly penalty: number },
  ...rings: readonly (readonly string[])[]
): string =>
  buildXml({
    level: of.level,
    penalty: of.penalty,
    character: 'className="Witch" ascendClassName="None"',
    spec: 'classId="1" ascendClassId="0"',
    nodes: walk(54447, 40),
    gem: gem('Spark', 'Spark', 8),
    pieces: [
      ['Weapon 1', 'Withered Wand', '30% increased Spell Damage'],
      ...COMMON.slice(0, 6).map(([slot, base]): Piece => [slot, base, '+20 to maximum Life']),
      ...rings.map((mods, at): Piece => [`Ring ${at + 1}`, 'Iron Ring', ...mods])
    ]
  })

/** In the first acts, with room on every piece. */
export const LOW_MERCENARY = buildXml({
  level: 14,
  character: 'className="Mercenary" ascendClassName="None"',
  spec: 'classId="9" ascendClassId="0"',
  nodes: walk(50986, 14),
  gem: gem('Explosive Grenade', 'ExplosiveGrenade', 4),
  pieces: [
    ['Weapon 1', 'Makeshift Crossbow', 'Adds 3 to 6 Physical Damage'],
    ['Helmet', 'Rusted Greathelm', '+14 to maximum Life'],
    ['Body Armour', 'Leather Vest'],
    ['Gloves', 'Suede Bracers', '+12 to Dexterity'],
    ['Boots', 'Rawhide Boots'],
    ['Belt', 'Rawhide Belt', '+18 to maximum Life'],
    ['Ring 1', 'Iron Ring', '+11% to Fire Resistance'],
    ['Ring 2', 'Ruby Ring']
  ]
})

/** In the endgame, with a cold resistance still open and pieces that are already full. */
export const HIGH_LICH = buildXml({
  level: 94,
  character: 'className="Witch" ascendClassName="Lich"',
  spec: 'classId="1" ascendClassId="3"',
  nodes: [...walk(54447, 110), 23710],
  gem: gem('Essence Drain', 'EssenceDrain', 19),
  pieces: [
    [
      'Weapon 1',
      'Withered Wand',
      '94% increased Chaos Damage',
      '+4 to Level of all Chaos Spell Skills',
      '28% increased Cast Speed'
    ],
    ['Weapon 2', 'Hallowed Focus', '+74 to maximum Energy Shield', '+31% to Fire Resistance'],
    [
      'Helmet',
      'Magus Tiara',
      '+88 to maximum Energy Shield',
      '71% increased Energy Shield',
      '+122 to maximum Mana',
      '+33% to Lightning Resistance',
      '+38% to Fire Resistance',
      '+31 to Intelligence'
    ],
    [
      'Body Armour',
      'Vile Robe',
      'UNIQUE',
      'Invented Robe',
      '+200 to maximum Energy Shield',
      '+30% to Fire Resistance'
    ],
    ['Gloves', 'Adorned Gloves', '+61 to maximum Life', '+24% to Lightning Resistance'],
    [
      'Boots',
      'Elaborate Sandals',
      '15% increased Movement Speed',
      '+72 to maximum Life',
      '+39% to Fire Resistance'
    ],
    [
      'Belt',
      'Heavy Belt',
      '+80 to maximum Life',
      '+27 to Strength',
      '+33% to Lightning Resistance'
    ],
    ['Amulet', 'Solar Amulet', '+3 to Level of all Chaos Spell Skills', '+41 to Intelligence'],
    ['Ring 1', 'Sapphire Ring', '+55 to maximum Life', '+38% to Lightning Resistance'],
    ['Ring 2', 'Prismatic Ring', '+64 to maximum Life', '+17% to Chaos Resistance']
  ]
})
