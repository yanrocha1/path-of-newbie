import { ITEM_SLOTS, STATS, type ItemSlot, type StatId } from '../highlight-targets'
import { officialGem } from './game-names'
import type { Poe2Build, Poe2BuildItem, Poe2TreeSpec } from './build-types'

/** Which of the build's sets are being looked at. */
export type BuildSelection = {
  itemSetId: string
  weaponSet: 1 | 2
  skillSetId: string
  /** 1-based, as in the file. */
  treeIndex: number
}

export type BuildGemView = {
  /** Its id in the conversation's marks: the game's own name for it, or its place in the list.
   *  The AI reads it, so it never carries text from the file. */
  id: string
  name: string
  level: number
  quality: number
  enabled: boolean
  supports: readonly string[]
  /** Its group's place in the set, 1-based. */
  group: number
  givenBy?: 'item' | 'ascendancy'
}

const SHOWN_GEMS = 60

const FILE_SLOTS: Record<ItemSlot, string> = {
  weapon: 'Weapon 1',
  offhand: 'Weapon 2',
  helmet: 'Helmet',
  body: 'Body Armour',
  gloves: 'Gloves',
  boots: 'Boots',
  belt: 'Belt',
  amulet: 'Amulet',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  lifeFlask: 'Flask 1',
  manaFlask: 'Flask 2',
  charm1: 'Charm 1',
  charm2: 'Charm 2',
  charm3: 'Charm 3'
}

/** The first name present answers; full damage counts every skill the person included. */
const FILE_STATS: Record<StatId, readonly string[]> = {
  life: ['Life'],
  shield: ['EnergyShield'],
  damage: ['FullDPS', 'CombinedDPS', 'TotalDPS'],
  fire: ['FireResist'],
  cold: ['ColdResist'],
  lightning: ['LightningResist'],
  chaos: ['ChaosResist']
}

/** The starts of the class and of the ascendancy come among them. */
const MOST_NODES_AT_FIRST = 3

/** The character's level, or null when the file does not say it. */
export function saidLevel(build: Poe2Build): number | null {
  const { level } = build.character
  // Path of Building writes 1 until somebody changes it, and so does a file without any: with a whole
  // tree taken it is nobody's level.
  const isLeftAsItWas =
    level === 1 && build.sets.trees.some(({ nodes }) => nodes.length > MOST_NODES_AT_FIRST)
  return build.source.kind === 'planner' || isLeftAsItWas ? null : level
}

function weaponSetOf(build: Poe2Build, itemSetId: string): 1 | 2 {
  return build.sets.items.find((set) => set.id === itemSetId)?.weaponSet === 2 ? 2 : 1
}

/** The sets the file was saved with: the only ones its numbers belong to. */
export function savedSelection(build: Poe2Build): BuildSelection {
  const { activeItemSetId, activeSkillSetId, activeTreeIndex } = build.sets
  return {
    itemSetId: activeItemSetId,
    weaponSet: weaponSetOf(build, activeItemSetId),
    skillSetId: activeSkillSetId,
    treeIndex: activeTreeIndex
  }
}

export function withItemSet(
  build: Poe2Build,
  selection: BuildSelection,
  itemSetId: string
): BuildSelection {
  return { ...selection, itemSetId, weaponSet: weaponSetOf(build, itemSetId) }
}

/** The place's name in the file. */
export function fileSlot({ weaponSet }: Pick<BuildSelection, 'weaponSet'>, slot: ItemSlot): string {
  const swapped = weaponSet === 2 && (slot === 'weapon' || slot === 'offhand')
  return swapped ? `${FILE_SLOTS[slot]} Swap` : FILE_SLOTS[slot]
}

export function wornItem(
  build: Poe2Build,
  selection: BuildSelection,
  slot: ItemSlot
): Poe2BuildItem | null {
  const slots = build.sets.items.find((set) => set.id === selection.itemSetId)?.slots
  return slots?.[fileSlot(selection, slot)] ?? null
}

/** Runes the file names for one place, such as "Helmet Rune #1". */
export function runesIn(
  build: Poe2Build,
  selection: BuildSelection,
  slot: ItemSlot
): readonly string[] {
  const runes = build.sets.items.find((set) => set.id === selection.itemSetId)?.runes ?? {}
  const prefix = `${fileSlot(selection, slot)} Rune #`
  return Object.entries(runes)
    .filter(([place]) => place.startsWith(prefix))
    .map(([, rune]) => rune)
}

/** Only numbers the file brings, and only while its own sets are shown. Nothing is calculated here:
 *  a missing one stays missing, never zero. */
export function savedStats(
  build: Poe2Build,
  selection: BuildSelection
): Partial<Record<StatId, number>> {
  const saved = savedSelection(build)
  const same =
    selection.itemSetId === saved.itemSetId &&
    selection.weaponSet === saved.weaponSet &&
    selection.skillSetId === saved.skillSetId &&
    selection.treeIndex === saved.treeIndex
  if (!same) {
    return {}
  }
  const { stats } = build.savedFileStats
  const found: Partial<Record<StatId, number>> = {}
  for (const stat of STATS) {
    // A life of 1 is of Chaos Inoculation, and the file still carries a resistance that counts for nothing.
    if (stat === 'chaos' && stats.Life === 1) {
      continue
    }
    const values = FILE_STATS[stat]
      .map((name) => stats[name])
      .filter((value) => value !== undefined)
    // A file with no skill included saves a full damage of zero beside the main skill's.
    const value = values.find((candidate) => candidate !== 0) ?? values[0]
    if (value !== undefined) {
      found[stat] = Math.round(value)
    }
  }
  return found
}

function gemId(name: string, place: number, taken: ReadonlySet<string>): string {
  const official = officialGem(name)
  const base = official
    ? official
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    : `gem-${place}`
  let id = base
  for (let copy = 2; taken.has(id); copy += 1) {
    id = `${base}-${copy}`
  }
  return id
}

/** Every skill gem of one set with the supports that share its group. */
export function gemsIn(build: Poe2Build, skillSetId: string): readonly BuildGemView[] {
  const groups = build.sets.skills.find((set) => set.id === skillSetId)?.groups ?? []
  const taken = new Set<string>()
  const gems: BuildGemView[] = []
  for (const group of groups) {
    const supports = group.supportGems.filter((gem) => gem.enabled).map((gem) => gem.name)
    for (const gem of group.activeGems) {
      if (gems.length === SHOWN_GEMS) {
        return gems
      }
      const id = gemId(gem.name, gems.length + 1, taken)
      taken.add(id)
      gems.push({
        id,
        name: gem.name,
        level: gem.level,
        quality: gem.quality,
        enabled: group.enabled && gem.enabled,
        supports,
        group: group.index,
        ...(group.givenBy && { givenBy: group.givenBy })
      })
    }
  }
  return gems
}

export function treeIn(build: Poe2Build, treeIndex: number): Poe2TreeSpec | null {
  return build.sets.trees[treeIndex - 1] ?? null
}

/** Points the file marks, each counted once. It may count the starting and ascendancy ones too. */
export function markedPoints(tree: Poe2TreeSpec): number {
  return new Set([...tree.nodes, ...tree.weaponSet1Nodes, ...tree.weaponSet2Nodes]).size
}

export type BuildPieces = {
  items: readonly ItemSlot[]
  stats: readonly StatId[]
  gems: readonly string[]
}

/** The pieces the conversation may point at: those of the sets the file was saved with. */
export function buildPieces(build: Poe2Build): BuildPieces {
  const saved = savedSelection(build)
  const stats = savedStats(build, saved)
  return {
    items: ITEM_SLOTS.filter((slot) => wornItem(build, saved, slot) !== null),
    stats: STATS.filter((stat) => stats[stat] !== undefined),
    gems: gemsIn(build, saved.skillSetId).map((gem) => gem.id)
  }
}
