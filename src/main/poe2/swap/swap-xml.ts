import type { Poe2CalculatedStats } from '../../../shared/poe2/engine'
import type { SwapAttribute } from '../../../shared/poe2/swap'
import type { SupportGem } from './support-gems'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  endOf,
  escapeXml,
  setAttribute,
  xmlPlaces,
  type XmlEdit,
  type XmlPlace
} from './xml-places'

/** One change of the file. Everything it does not name stays as Path of Building wrote it. */
export type SwapEdit =
  | {
      readonly kind: 'item'
      readonly slot: string
      readonly raw: string
      /** Places the engine left empty with it, as the other hand of a two-handed weapon. */
      readonly emptied: readonly string[]
    }
  | {
      readonly kind: 'support'
      readonly group: number
      readonly index: number
      readonly gem: SupportGem | null
    }
  | {
      readonly kind: 'point'
      readonly add: readonly number[]
      readonly remove: readonly number[]
      readonly attributeNodes: readonly number[]
      readonly attribute: SwapAttribute
    }

export const one = (root: XmlPlace, tag: string): XmlPlace | undefined => childrenOf(root, tag)[0]

export function active(
  xml: string,
  parent: XmlPlace,
  tag: string,
  name: string
): XmlPlace | undefined {
  const sets = childrenOf(parent, tag)
  const id = attributeOf(xml, parent, name)
  return sets.find((set) => attributeOf(xml, set, 'id') === id)
}

function itemEdits(xml: string, root: XmlPlace, edit: SwapEdit & { kind: 'item' }): XmlEdit[] {
  const items = one(root, 'Items')
  const set = items && active(xml, items, 'ItemSet', 'activeItemSet')
  if (!items || !set) {
    throw new Error('no active set of items')
  }
  const ids = childrenOf(items, 'Item').map((item) => Number(attributeOf(xml, item, 'id')) || 0)
  const id = String(Math.max(0, ...ids) + 1)
  const slots = childrenOf(set, 'Slot')
  const placed = (name: string): XmlPlace | undefined =>
    slots.find((slot) => attributeOf(xml, slot, 'name') === name)
  const worn = placed(edit.slot)
  const [first] = items.children
  const at = first?.start ?? items.closeStart
  return [
    { from: at, to: at, text: `<Item id="${id}">\n${escapeXml(edit.raw)}\n</Item>\n` },
    worn
      ? setAttribute(xml, worn, 'itemId', id)
      : appendChild(xml, set, `<Slot name="${escapeXml(edit.slot)}" itemId="${id}"/>`),
    ...edit.emptied.flatMap((name) => {
      const slot = placed(name)
      return slot ? [setAttribute(xml, slot, 'itemId', '0')] : []
    })
  ]
}

export function activeSkills(xml: string, root: XmlPlace): readonly XmlPlace[] {
  const skills = one(root, 'Skills')
  const set = skills && (active(xml, skills, 'SkillSet', 'activeSkillSet') ?? skills)
  return childrenOf(set, 'Skill')
}

/** The engine's place for each of the file's groups: one the person removed stays in the file, but
 *  the engine does not count it. */
export function engineGroup(xml: string, fileGroup: number): number | null {
  const skills = activeSkills(xml, xmlPlaces(xml))
  const removed = (skill: XmlPlace): boolean => attributeOf(xml, skill, 'removed') === 'true'
  const skill = skills[fileGroup - 1]
  return skill && !removed(skill)
    ? skills.slice(0, fileGroup).filter((before) => !removed(before)).length
    : null
}

/** As Path of Building adds a support: first level, no quality. */
export function gemElement(gem: SupportGem): string {
  const written = {
    nameSpec: gem.name,
    skillId: gem.skillId,
    gemId: gem.gameId,
    variantId: gem.variantId,
    level: '1',
    quality: '0',
    enabled: 'true',
    enableGlobal1: 'true',
    enableGlobal2: 'true',
    count: '1'
  }
  const attributes = Object.entries(written).map(([name, value]) => `${name}="${escapeXml(value)}"`)
  return `<Gem ${attributes.join(' ')}/>`
}

function supportEdits(
  xml: string,
  root: XmlPlace,
  edit: SwapEdit & { kind: 'support' }
): XmlEdit[] {
  const group = activeSkills(xml, root)[edit.group - 1]
  const gems = childrenOf(group, 'Gem')
  if (!group || edit.index > gems.length + 1) {
    throw new Error('no such group')
  }
  const old = gems[edit.index - 1]
  const element = edit.gem ? gemElement(edit.gem) : ''
  return [
    old ? { from: old.start, to: endOf(old), text: element } : appendChild(xml, group, element)
  ]
}

export const numbersIn = (list: string | null): number[] => (list?.match(/\d+/g) ?? []).map(Number)
export const OVERRIDES = { str: 'strNodes', dex: 'dexNodes', int: 'intNodes' } as const

function pointEdits(xml: string, root: XmlPlace, edit: SwapEdit & { kind: 'point' }): XmlEdit[] {
  const tree = one(root, 'Tree')
  const spec = childrenOf(tree, 'Spec')[
    Number((tree && attributeOf(xml, tree, 'activeSpec')) ?? 1) - 1
  ]
  const nodes = spec && attributeOf(xml, spec, 'nodes')
  if (!spec || nodes === null || nodes === undefined) {
    throw new Error('no active tree')
  }
  const gone = new Set(edit.remove)
  const without = (list: string | null): number[] => numbersIn(list).filter((id) => !gone.has(id))
  const edits = [setAttribute(xml, spec, 'nodes', [...without(nodes), ...edit.add].join(','))]
  for (const set of spec.children.filter(({ tag }) => /^WeaponSet\d$/.test(tag))) {
    const listed = attributeOf(xml, set, 'nodes')
    if (numbersIn(listed).some((id) => gone.has(id))) {
      edits.push(setAttribute(xml, set, 'nodes', without(listed).join(',')))
    }
  }
  const overrides = one(spec, 'Overrides')
  // What was chosen inside a point goes with it, and never waits for it to come back.
  const changed = new Set([...edit.remove, ...edit.add])
  for (const chosen of childrenOf(overrides, 'VariantOverride')) {
    if (changed.has(Number(attributeOf(xml, chosen, 'nodeId')))) {
      edits.push({ from: chosen.start, to: endOf(chosen), text: '' })
    }
  }
  const override = overrides && one(overrides, 'AttributeOverride')
  const lists = Object.entries(OVERRIDES).map(([attribute, name]) => {
    const kept = without(override ? attributeOf(xml, override, name) : null)
    const added = attribute === edit.attribute ? edit.attributeNodes : []
    return [name, [...kept, ...added].join(',')] as const
  })
  if (override) {
    // One edit each, all inside the same opening tag.
    return [...edits, ...lists.map(([name, list]) => setAttribute(xml, override, name, list))]
  }
  if (edit.attributeNodes.length > 0) {
    const element = `<AttributeOverride ${lists.map(([name, list]) => `${name}="${list}"`).join(' ')}/>`
    edits.push(
      overrides
        ? appendChild(xml, overrides, element)
        : appendChild(xml, spec, `<Overrides>${element}</Overrides>`)
    )
  }
  return edits
}

/** The numbers the file carries, as Path of Building names them. */
const FILE_STATS: Readonly<Record<string, (stats: Poe2CalculatedStats) => number | null>> = {
  Life: ({ resources }) => resources.life,
  EnergyShield: ({ resources }) => resources.energyShield,
  FullDPS: ({ offence }) => offence.fullDps,
  CombinedDPS: ({ offence }) => offence.combinedDps,
  TotalDPS: ({ offence }) => offence.totalDps,
  FireResist: ({ resistances }) => resistances.fire.value,
  ColdResist: ({ resistances }) => resistances.cold.value,
  LightningResist: ({ resistances }) => resistances.lightning.value,
  ChaosResist: ({ resistances }) => resistances.chaos.value
}
const OLD_STATS: ReadonlySet<string> = new Set(['PlayerStat', 'MinionStat', 'FullDPSSkill'])

/** The file's own numbers are of the build before: the engine's new ones take their place. */
export function statEdits(xml: string, root: XmlPlace, stats: Poe2CalculatedStats): XmlEdit[] {
  const build = one(root, 'Build')
  if (!build) {
    throw new Error('no build section')
  }
  const written = Object.entries(FILE_STATS).flatMap(([name, read]) => {
    const value = read(stats)
    return value === null ? [] : [`<PlayerStat stat="${name}" value="${value}"/>`]
  })
  const gone = build.children
    .filter(({ tag }) => OLD_STATS.has(tag))
    .map((place) => ({ from: place.start, to: endOf(place), text: '' }))
  return [...gone, appendChild(xml, build, written.join('\n'))]
}

/** The build's text with one swap in it. Without `stats` it keeps the numbers of the file, which are of
 *  the build before. Throws when the file has no place for it. */
export function swappedXml(xml: string, edit: SwapEdit, stats: Poe2CalculatedStats | null): string {
  const root = xmlPlaces(xml)
  const edits =
    edit.kind === 'item'
      ? itemEdits(xml, root, edit)
      : edit.kind === 'support'
        ? supportEdits(xml, root, edit)
        : pointEdits(xml, root, edit)
  return applyEdits(xml, [...edits, ...(stats ? statEdits(xml, root, stats) : [])])
}
