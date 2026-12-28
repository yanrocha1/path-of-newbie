import {
  Poe2BuildError,
  type Poe2PlannedGem,
  type Poe2PlannerPlan
} from '../../../shared/poe2/build'
import { readPlannerFile, type PlannerFile, type PlannerItem } from './planner-file'
import {
  gemKey,
  PLANNER_TREE_VERSION,
  type PlannerClass,
  type PlannerGameData,
  type PlannerGem,
  type PlannerUnique
} from './planner-game-data'
import { countApart, inOrder, pointsOf, type PlannerPoint } from './planner-points'
import { noteList } from './planner-note-list'
import { isAt, levelsHeld, stagesOf, type PlannerStage } from './planner-stages'
import { plainNote, type PlannerAttribute } from './planner-words'
import { sanitizePlainText } from './pob-item-parser'

export const PLACES: Readonly<Record<string, string>> = {
  Weapon1: 'Weapon 1',
  Offhand1: 'Weapon 2',
  Weapon2: 'Weapon 1 Swap',
  Offhand2: 'Weapon 2 Swap',
  Helm1: 'Helmet',
  BodyArmour1: 'Body Armour',
  Gloves1: 'Gloves',
  Boots1: 'Boots',
  Belt1: 'Belt',
  Amulet1: 'Amulet',
  Ring1: 'Ring 1',
  Ring2: 'Ring 2',
  Ring3: 'Ring 3'
}
const CHARMS = ['Charm 1', 'Charm 2', 'Charm 3']
export const BELT = ['Flask 1', 'Flask 2', ...CHARMS]

/** Flasks and charms share one inventory in the game; some sites write the second flask apart, or the
 *  charms, by the game's old name for a place that no other item of this one goes in. */
function placeOf({ id, place }: PlannerItem): string | null {
  return id === 'Flask1'
    ? (BELT[place ?? 0] ?? null)
    : id === 'Trinket1'
      ? (CHARMS[place ?? 0] ?? null)
      : id === 'Flask2'
        ? 'Flask 2'
        : Object.hasOwn(PLACES, id)
          ? (PLACES[id] ?? null)
          : null
}

/** The ascendancy whose points the file has, when it does not say one and they are all of the same. */
function ascendancyByPoints(file: PlannerFile, game: PlannerGameData): string | null {
  const said = file.ascendancy ? game.classes.get(file.ascendancy) : undefined
  if (file.ascendancy && !said) {
    return null
  }
  const names = new Set(file.passives.flatMap(({ id }) => game.nodes.get(id)?.ascendancy ?? []))
  const [found, ...others] = [...game.ascendancies].filter(
    ([, { ascendancy }]) => ascendancy !== null && names.has(ascendancy)
  )
  return found &&
    others.length === 0 &&
    names.size === 1 &&
    (!said || said.className === found[1].className)
    ? found[0]
    : null
}

/** Whose the file is; null for what it does not tell. */
export function whoIn(
  file: PlannerFile,
  game: PlannerGameData
): { readonly className: string | null; readonly ascendancy: string | null } {
  const { points, starts } = pointsOf(file, game)
  const { who, known } = classOf(file, points, starts, game)
  return { className: known ? who.className : null, ascendancy: known ? who.ascendancy : null }
}

/** The class by its ascendancy, else by where the points begin. Two classes may share that place. */
function classOf(
  file: PlannerFile,
  points: readonly PlannerPoint[],
  listed: readonly number[],
  game: PlannerGameData
): { who: PlannerClass; known: boolean; starts: number[]; ascended: string } {
  const startsOf = ({ className, ascendancy, beginsAs }: PlannerClass): number[] =>
    [...game.starts].flatMap(([start, names]) =>
      names.includes(className) || names.includes(beginsAs ?? ascendancy ?? '') ? [start] : []
    )
  const id = ascendancyByPoints(file, game) ?? file.ascendancy ?? ''
  const said = game.ascendancies.get(id) ?? game.classes.get(id)
  if (said) {
    const ascended = said.ascendancy ? id : ''
    return { who: said, known: true, starts: startsOf(said), ascended }
  }
  const possible = [...game.starts].flatMap(([start, names]) =>
    listed.includes(start) || points.some(({ links }) => links.includes(start))
      ? names.flatMap((name) => game.classes.get(name) ?? [])
      : []
  )
  const [first] = possible.length > 0 ? possible : [...game.classes.values()]
  if (!first) {
    throw new Poe2BuildError('unknown-version', 'the game data has no classes')
  }
  return {
    who: first,
    known: possible.length === 1,
    starts: [...new Set(possible.flatMap(startsOf))],
    ascended: ''
  }
}

/** What the game asks of the character for each level of a skill gem; the same for all of them. */
const GEM_LEVELS = [0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90]

/** The first character level that can use the gem at its lowest. */
export const gemUsableFrom = ({ tier = 0 }: PlannerGem): number =>
  GEM_LEVELS[Math.max(1, tier) - 1] ?? 0

/** The character level a gem of this level asks. */
export const gemAsksLevel = (gemLevel: number): number =>
  GEM_LEVELS[Math.min(gemLevel, GEM_LEVELS.length) - 1] ?? 0

/** Whether a character of this level can already use the gem at its lowest. */
export const isGemAllowed = (gem: PlannerGem, level: number): boolean => gemUsableFrom(gem) <= level

export const gemLevelAt = (gem: PlannerGem, level: number): number =>
  Math.max(1, Math.min(gem.maxLevel, GEM_LEVELS.filter((asked) => asked <= level).length))

const escaped = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

export const gemFor = (id: string, game: PlannerGameData): PlannerGem | null =>
  game.gems.get(gemKey(id)) ?? null

/** `level` is the character's. */
export function gemXml(gem: PlannerGem, level: number): string {
  const { name, gameId, variantId, skillId } = gem
  return `<Gem nameSpec="${escaped(name)}" gemId="${escaped(gameId)}" variantId="${escaped(variantId)}" skillId="${escaped(skillId)}" level="${gemLevelAt(gem, level)}" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/>`
}

const stageTitle = ({ from, to }: PlannerStage): string => `Level ${from}-${to}`

function treeXml(
  here: readonly PlannerPoint[],
  who: PlannerClass,
  ascended: string,
  stage: PlannerStage
): string {
  const ids = (some: readonly PlannerPoint[]): string =>
    [...new Set(some.map(({ node }) => node))].join(',')
  const inSet = (set: 1 | 2): string => ids(here.filter(({ weaponSet }) => weaponSet === set))
  const giving = (one: PlannerAttribute): string =>
    ids(here.filter(({ attribute }) => attribute === one))
  return `<Spec title="${stageTitle(stage)}" treeVersion="${PLANNER_TREE_VERSION}" classInternalId="${who.classInternalId}" ascendancyInternalId="${escaped(ascended)}" nodes="${ids(here)}"><WeaponSet1 nodes="${inSet(1)}"/><WeaponSet2 nodes="${inSet(2)}"/><Overrides><AttributeOverride strNodes="${giving('str')}" dexNodes="${giving('dex')}" intNodes="${giving('int')}"/></Overrides></Spec>`
}

function skillsXml(
  file: PlannerFile,
  game: PlannerGameData,
  stage: PlannerStage,
  at: number,
  id: number
): string {
  const groups = file.skills
    .filter((skill) => isAt(skill, at))
    .map((skill) => {
      const gems = [skill, ...skill.supports.filter((support) => isAt(support, at))]
        .flatMap((entry) => gemFor(entry.id, game) ?? [])
        .map((gem) => gemXml(gem, stage.to))
      return gems.length > 0 && gemFor(skill.id, game)
        ? `<Skill enabled="true" mainActiveSkill="1">${gems.join('')}</Skill>`
        : ''
    })
  return `<SkillSet id="${id}" title="${stageTitle(stage)}">${groups.join('')}</SkillSet>`
}

function itemXml(unique: PlannerUnique, id: number): string {
  const { name, base, implicits, explicits } = unique
  const lines = [
    'Rarity: UNIQUE',
    name,
    base,
    `Implicits: ${implicits.length}`,
    ...implicits,
    ...explicits
  ]
  return `<Item id="${id}">\n${escaped(lines.join('\n'))}\n</Item>`
}

/** How many of these have none of their kind among the seen ones. */
function unseen<T>(all: readonly T[], idOf: (one: T) => unknown, seen: readonly T[]): number {
  const ids = new Set(seen.map(idOf))
  return new Set(all.map(idOf).filter((id) => !ids.has(id))).size
}

/** The game's build file as Path of Building's, so the engine and every screen read it like any
 *  other, and beside it what that format cannot hold. Only names and numbers of the game's own lists
 *  go in: nothing somebody wrote in the file does. */
export const plannerBuild = (text: string, game: PlannerGameData): PlannerBuild =>
  buildOfPlanner(readPlannerFile(text), game)

export type PlannerBuild = { readonly xml: string; readonly plan: Poe2PlannerPlan }

/** `begins`: where each phase of a guide begins, when the file is of several joined. */
export function buildOfPlanner(
  file: PlannerFile,
  game: PlannerGameData,
  begins: readonly number[] = []
): PlannerBuild {
  const stages = stagesOf(file, begins)
  const last = stages.at(-1)
  const { points: found, unknown: unknownPoints, starts: listed } = pointsOf(file, game)
  const { who, known, starts, ascended } = classOf(file, found, listed, game)
  const points = inOrder(found, starts)
  const held = stages.map((stage) => ({ stage, ...levelsHeld(file, stage.to) }))
  const trees = held.map((at) => points.filter((point) => isAt(point, at.points)))

  const uniques = new Map<PlannerUnique, number>()
  const lostGems = new Set<string>()
  const lostItems = new Set<string>()
  const { notes, note } = noteList()
  const plannedGems: Poe2PlannedGem[] = []
  for (const skill of file.skills) {
    const main = gemFor(skill.id, game)?.name
    for (const entry of [skill, ...skill.supports]) {
      const gem = gemFor(entry.id, game)
      if (gem) {
        note('gem', gem.name, entry, plainNote(entry.note), entry === skill ? undefined : main)
        if (entry === skill || main) {
          const { from, to } = entry
          plannedGems.push({
            name: gem.name,
            ...(entry !== skill && main && { skill: main }),
            from: Math.max(from, skill.from),
            to: Math.min(to, skill.to)
          })
        }
      } else {
        lostGems.add(entry.id)
      }
    }
  }
  const worn = file.items.flatMap((item) => {
    const place = placeOf(item)
    const unique = item.unique ? game.uniques.get(item.unique.toLowerCase()) : undefined
    if (!place) {
      lostItems.add(item.id)
      return []
    }
    if (item.unique && !unique) {
      lostItems.add(item.unique)
    }
    const name = item.unique && !unique ? sanitizePlainText(item.unique, 80).trim() : ''
    note('item', place, item, [name, plainNote(item.note)].filter(Boolean).join('\n'))
    if (!unique) {
      return []
    }
    uniques.set(unique, uniques.get(unique) ?? uniques.size + 1)
    return [{ ...item, place, id: uniques.get(unique) ?? 0 }]
  })

  for (const passive of file.passives) {
    const node = game.nodes.get(passive.id)
    if (node && !game.starts.has(node.id)) {
      note('point', String(node.id), passive, plainNote(passive.note))
    }
  }

  const itemSets = held.map(({ stage, items }, index) => {
    const slots = new Map<string, number>()
    for (const item of worn.filter((one) => isAt(one, items))) {
      slots.set(item.place, slots.get(item.place) ?? item.id)
    }
    const inside = [...slots].map(([name, id]) => `<Slot name="${name}" itemId="${id}"/>`).join('')
    return `<ItemSet id="${index + 1}" title="${stageTitle(stage)}">${inside}</ItemSet>`
  })
  // Shown and calculated first: the whole build, as the sites do.
  const active = stages.length
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<PathOfBuilding2>',
    `<Build level="${last?.to ?? 100}" targetVersion="0_1" className="${known ? escaped(who.className) : ''}" ascendClassName="${escaped(who.ascendancy ?? 'None')}" mainSocketGroup="1"/>`,
    `<Tree activeSpec="${active}">${stages.map((stage, index) => treeXml(trees[index] ?? [], who, ascended, stage)).join('')}</Tree>`,
    `<Skills activeSkillSet="${active}">${held.map(({ stage, gems }, index) => skillsXml(file, game, stage, gems, index + 1)).join('')}</Skills>`,
    `<Items activeItemSet="${active}">${[...uniques].map(([unique, id]) => itemXml(unique, id)).join('')}${itemSets.join('')}</Items>`,
    '</PathOfBuilding2>'
  ].join('\n')

  return {
    xml,
    plan: {
      points: points.map(({ node, from, to, weaponSet, ofAscendancy, links }) => ({
        node,
        from,
        to,
        weaponSet,
        ofAscendancy,
        links
      })),
      starts,
      gems: plannedGems,
      notes,
      unknown: { points: unknownPoints, gems: lostGems.size, items: lostItems.size },
      leftOut: {
        points: unseen(points, ({ node }) => node, trees.flat()),
        gems: unseen(
          file.skills.filter(({ id }) => gemFor(id, game)),
          ({ id }) => id,
          file.skills.filter((skill) => held.some(({ gems }) => isAt(skill, gems)))
        ),
        items: unseen(
          worn,
          ({ id }) => id,
          worn.filter((item) => held.some(({ items }) => isAt(item, items)))
        )
      },
      apart: countApart(points, starts),
      attributesUnsaid: points.filter((point) => point.isAttribute && !point.attribute).length,
      classKnown: known,
      ascendancy: who.ascendancy
        ? 'known'
        : file.ascendancy && !game.classes.has(file.ascendancy)
          ? 'unknown'
          : 'unsaid'
    }
  }
}
