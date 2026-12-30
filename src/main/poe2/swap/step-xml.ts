import type {
  Poe2BuildPlan,
  Poe2CalculatedStats,
  Poe2PlanAttribute
} from '../../../shared/poe2/engine'
import type { SwapAttribute } from '../../../shared/poe2/swap'
import type { SupportGem } from './support-gems'
import { active, activeSkills, gemElement, numbersIn, one, OVERRIDES, statEdits } from './swap-xml'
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

/** What the engine tells of a step, to write it in the file. */
export type StepTexts = {
  /** Every piece the step changes, whole, with its runes and its anointment. */
  readonly items: readonly { readonly slot: string; readonly raw: string }[]
  /** The weapon set the main skill uses. */
  readonly weaponSet: number
}

export const ATTRIBUTE_OF = {
  Strength: 'str',
  Dexterity: 'dex',
  Intelligence: 'int'
} as const satisfies Record<Poe2PlanAttribute, SwapAttribute>

const JEWEL = /^Jewel (\d+)$/

/** The file's place for one of the engine's groups, which leaves out those the person removed. */
export function fileGroup(xml: string, engineGroup: number): number | null {
  const kept = activeSkills(xml, xmlPlaces(xml)).flatMap((skill, at) =>
    attributeOf(xml, skill, 'removed') === 'true' ? [] : [at + 1]
  )
  return kept[engineGroup - 1] ?? null
}

/** The jewels go in the tree, and any other piece in the active set. */
function itemEdits(
  xml: string,
  root: XmlPlace,
  pieces: StepTexts['items']
): { readonly edits: readonly XmlEdit[]; readonly jewels: ReadonlyMap<string, string> } {
  const jewels = new Map<string, string>()
  if (pieces.length === 0) {
    return { edits: [], jewels }
  }
  const items = one(root, 'Items')
  const set = items && active(xml, items, 'ItemSet', 'activeItemSet')
  if (!items || !set) {
    throw new Error('no active set of items')
  }
  const last = Math.max(
    0,
    ...childrenOf(items, 'Item').map((item) => Number(attributeOf(xml, item, 'id')) || 0)
  )
  const slots = childrenOf(set, 'Slot')
  const edits: XmlEdit[] = []
  const texts: string[] = []
  const added: string[] = []
  pieces.forEach(({ slot, raw }, at) => {
    const id = String(last + at + 1)
    texts.push(`<Item id="${id}">\n${escapeXml(raw)}\n</Item>\n`)
    const [, socket] = JEWEL.exec(slot) ?? []
    const worn = slots.find((place) => attributeOf(xml, place, 'name') === slot)
    if (socket !== undefined) {
      jewels.set(socket, id)
    } else if (worn) {
      edits.push(setAttribute(xml, worn, 'itemId', id))
    } else {
      added.push(`<Slot name="${escapeXml(slot)}" itemId="${id}"/>`)
    }
  })
  const start = items.children[0]?.start ?? items.closeStart
  edits.push({ from: start, to: start, text: texts.join('') })
  return {
    edits: added.length > 0 ? [...edits, appendChild(xml, set, added.join(''))] : edits,
    jewels
  }
}

/** Each support keeps the place of the one it replaces; one in an open socket comes last. */
function supportEdits(
  xml: string,
  root: XmlPlace,
  supports: Poe2BuildPlan['supports'],
  gems: readonly SupportGem[]
): readonly XmlEdit[] {
  const skills = activeSkills(xml, root)
  const opened = new Map<XmlPlace, string[]>()
  const edits = supports.map(({ group, index, gemId }): XmlEdit | null => {
    const place = fileGroup(xml, group)
    const skill = place === null ? undefined : skills[place - 1]
    const gem = gems.find((known) => known.gemId === gemId)
    if (!skill || (gemId !== undefined && !gem)) {
      throw new Error('no such group or support')
    }
    const element = gem ? gemElement(gem) : ''
    const old = childrenOf(skill, 'Gem')[index - 1]
    if (old) {
      return { from: old.start, to: endOf(old), text: element }
    }
    opened.set(skill, [...(opened.get(skill) ?? []), element])
    return null
  })
  return [
    ...edits.filter((edit) => edit !== null),
    ...[...opened].map(([skill, elements]) => appendChild(xml, skill, elements.join('')))
  ]
}

/** The engine only changes the skill of a group, and it is always the first gem. */
function levelEdits(xml: string, root: XmlPlace, gems: Poe2BuildPlan['gems']): readonly XmlEdit[] {
  const skills = activeSkills(xml, root)
  return gems.flatMap(({ group, level, quality }) => {
    const place = fileGroup(xml, group)
    const gem = place === null ? undefined : childrenOf(skills[place - 1], 'Gem')[0]
    if (!gem) {
      throw new Error('no such skill')
    }
    return [
      ...(level === undefined ? [] : [setAttribute(xml, gem, 'level', String(level))]),
      ...(quality === undefined ? [] : [setAttribute(xml, gem, 'quality', String(quality))])
    ]
  })
}

function treeEdits(
  xml: string,
  root: XmlPlace,
  { add, remove, mainOnly, attributes }: Poe2BuildPlan,
  weaponSet: number,
  jewels: ReadonlyMap<string, string>
): readonly XmlEdit[] {
  if (add.length + remove.length + attributes.length + jewels.size === 0) {
    return []
  }
  const tree = one(root, 'Tree')
  const spec = childrenOf(tree, 'Spec')[
    Number((tree && attributeOf(xml, tree, 'activeSpec')) ?? 1) - 1
  ]
  const nodes = spec && attributeOf(xml, spec, 'nodes')
  if (!spec || nodes === null || nodes === undefined) {
    throw new Error('no active tree')
  }
  const edits: XmlEdit[] = []
  /** New elements of the tree, all in one place: two edits of it would write over each other. */
  const added: string[] = []
  const gone = new Set(remove)
  const changed = new Set([...remove, ...attributes.map(({ id }) => id)])
  const list = (written: string | null, without: ReadonlySet<number>, more: readonly number[]) =>
    [...numbersIn(written).filter((id) => !without.has(id)), ...more].join(',')

  edits.push(setAttribute(xml, spec, 'nodes', list(nodes, gone, add)))
  const mainSet = `WeaponSet${weaponSet}`
  for (const set of spec.children.filter(({ tag }) => /^WeaponSet\d$/.test(tag))) {
    const listed = attributeOf(xml, set, 'nodes')
    const now = list(listed, gone, set.tag === mainSet ? mainOnly : [])
    if (now !== numbersIn(listed).join(',')) {
      edits.push(setAttribute(xml, set, 'nodes', now))
    }
  }
  if (mainOnly.length > 0 && childrenOf(spec, mainSet).length === 0) {
    added.push(`<${mainSet} nodes="${mainOnly.join(',')}"/>`)
  }

  const overrides = one(spec, 'Overrides')
  const override = overrides && one(overrides, 'AttributeOverride')
  const lists = Object.entries(OVERRIDES).map(([attribute, name]) => {
    const chosen = attributes.flatMap((node) =>
      ATTRIBUTE_OF[node.attribute] === attribute ? [node.id] : []
    )
    return [
      name,
      list(override ? attributeOf(xml, override, name) : null, changed, chosen)
    ] as const
  })
  if (override) {
    edits.push(...lists.map(([name, ids]) => setAttribute(xml, override, name, ids)))
  } else if (attributes.length > 0) {
    const element = `<AttributeOverride ${lists.map(([name, ids]) => `${name}="${ids}"`).join(' ')}/>`
    if (overrides) {
      edits.push(appendChild(xml, overrides, element))
    } else {
      added.push(`<Overrides>${element}</Overrides>`)
    }
  }

  const sockets = one(spec, 'Sockets')
  const opened: string[] = []
  for (const socket of childrenOf(sockets, 'Socket')) {
    const id = attributeOf(xml, socket, 'nodeId') ?? ''
    const jewel = jewels.get(id)
    if (jewel !== undefined || gone.has(Number(id))) {
      edits.push(setAttribute(xml, socket, 'itemId', jewel ?? '0'))
    }
  }
  const known = new Set(
    childrenOf(sockets, 'Socket').map((socket) => attributeOf(xml, socket, 'nodeId'))
  )
  for (const [id, jewel] of jewels) {
    if (!known.has(id)) {
      opened.push(`<Socket nodeId="${id}" itemId="${jewel}"/>`)
    }
  }
  if (opened.length > 0) {
    if (sockets) {
      edits.push(appendChild(xml, sockets, opened.join('')))
    } else {
      added.push(`<Sockets>${opened.join('')}</Sockets>`)
    }
  }
  return added.length > 0 ? [...edits, appendChild(xml, spec, added.join(''))] : edits
}

/** The build's text with a whole step in it, of as many kinds as the step has. Without `stats` it
 *  keeps the numbers of the file, which are of the build before. Throws when the file has no place
 *  for some of it. */
export function steppedXml(
  xml: string,
  changes: Poe2BuildPlan,
  { items, weaponSet }: StepTexts,
  gems: readonly SupportGem[],
  stats: Poe2CalculatedStats | null
): string {
  const root = xmlPlaces(xml)
  const pieces = itemEdits(xml, root, items)
  return applyEdits(xml, [
    ...pieces.edits,
    ...supportEdits(xml, root, changes.supports, gems),
    ...levelEdits(xml, root, changes.gems),
    ...treeEdits(xml, root, changes, weaponSet, pieces.jewels),
    ...(stats ? statEdits(xml, root, stats) : [])
  ])
}
