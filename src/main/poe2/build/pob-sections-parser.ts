import type {
  Poe2BuildItem,
  Poe2ConfigEntry,
  Poe2ConfigSet,
  Poe2Gem,
  Poe2ItemSet,
  Poe2SkillGroup,
  Poe2SkillSet
} from '../../../shared/poe2/build'
import { skillFacts, supportFacts } from '../../../shared/poe2/gem-order/gem-facts'
import { MAX_POB_TEXT_CHARS } from './build-limits'
import { parsePobItemText, sanitizeKey, sanitizePlainText } from './pob-item-parser'
import { childElements, directText, firstChildElement, type XmlElement } from './safe-xml'

export function parseIntOr(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback
  }
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === 'true') {
    return true
  }
  if (value === 'false') {
    return false
  }
  return fallback
}

function parseItemSetSlots(
  container: XmlElement,
  catalog: ReadonlyMap<string, Poe2BuildItem>
): Pick<Poe2ItemSet, 'slots' | 'jewelSockets' | 'runes'> {
  const slots: Record<string, Poe2BuildItem> = {}
  const jewelSockets: Record<string, Poe2BuildItem> = {}
  const runes: Record<string, string> = {}

  for (const slotEl of childElements(container, 'Slot')) {
    const slotName = sanitizeKey(slotEl.attrs.name)
    const itemId = sanitizeKey(slotEl.attrs.itemId)
    if (!slotName || !itemId || itemId === '0') {
      continue
    }
    const item = catalog.get(itemId)
    if (item) {
      slots[slotName] = item
    }
  }

  for (const socketEl of childElements(container, 'SocketIdURL')) {
    const nodeId = sanitizeKey(socketEl.attrs.nodeId)
    const itemId = sanitizeKey(socketEl.attrs.itemId)
    if (!nodeId || !itemId || itemId === '0') {
      continue
    }
    const item = catalog.get(itemId)
    if (item) {
      jewelSockets[nodeId] = item
    }
  }

  for (const runeEl of childElements(container, 'RuneSlot')) {
    const slotName = sanitizeKey(runeEl.attrs.slotName)
    const runeName = sanitizePlainText(runeEl.attrs.runeName ?? '', 80).trim()
    if (slotName && runeName && runeName !== 'None') {
      runes[slotName] = runeName
    }
  }

  return { slots, jewelSockets, runes }
}

export function parseItemsSection(root: XmlElement): {
  sets: Poe2ItemSet[]
  activeItemSetId: string
  catalog: Map<string, Poe2BuildItem>
} {
  const catalog = new Map<string, Poe2BuildItem>()
  const itemsEl = firstChildElement(root, 'Items')
  if (!itemsEl) {
    return {
      sets: [{ id: '1', title: 'Default', weaponSet: 1, slots: {}, jewelSockets: {}, runes: {} }],
      activeItemSetId: '1',
      catalog
    }
  }

  for (const itemEl of childElements(itemsEl, 'Item')) {
    const id = sanitizeKey(itemEl.attrs.id)
    if (!id) {
      continue
    }
    catalog.set(id, parsePobItemText(id, directText(itemEl)))
  }

  const itemSetEls = childElements(itemsEl, 'ItemSet')
  const sets: Poe2ItemSet[] = []
  if (itemSetEls.length > 0) {
    for (let i = 0; i < itemSetEls.length; i += 1) {
      const setEl = itemSetEls[i]!
      const id = sanitizeKey(setEl.attrs.id) || String(i + 1)
      const title = sanitizePlainText(setEl.attrs.title ?? '', 120).trim() || `Set ${id}`
      const weaponSet = parseIntOr(setEl.attrs.weaponSet, 1)
      sets.push({ id, title, weaponSet, ...parseItemSetSlots(setEl, catalog) })
    }
  } else {
    sets.push({
      id: '1',
      title: 'Default',
      weaponSet: parseIntOr(itemsEl.attrs.weaponSet, 1),
      ...parseItemSetSlots(itemsEl, catalog)
    })
  }

  const requestedActive = sanitizeKey(itemsEl.attrs.activeItemSet)
  const activeItemSetId =
    requestedActive && sets.some((set) => set.id === requestedActive)
      ? requestedActive
      : sets[0]!.id

  return { sets, activeItemSetId, catalog }
}

/** "SupportingFirePlayer" is the skill Supporting Fire: the list of the game's skills says which are. */
const isSkillOfGame = (name: string, skillId: string): boolean =>
  [name, skillId.replace(/Player$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')].some(
    (one) => skillFacts(one) !== null && supportFacts(one) === null
  )

function isSupportGem(name: string, gemId: string, skillId: string, variantId: string): boolean {
  if (isSkillOfGame(name, skillId)) {
    return false
  }
  return (
    gemId.includes('/SupportGem') ||
    skillId.startsWith('Support') ||
    variantId.endsWith('Support') ||
    /Support(?:Two|Three|Four|Five)?$/.test(variantId)
  )
}

/** Path of Building names what gives a skill that is not a gem: "Item:3:…", "Tree:123", "Default Attack". */
function giverOf(source: string | undefined): Pick<Poe2SkillGroup, 'givenBy'> {
  return !source ? {} : { givenBy: source.startsWith('Tree:') ? 'ascendancy' : 'item' }
}

function parseSkillGroups(container: XmlElement): Poe2SkillGroup[] {
  const groups: Poe2SkillGroup[] = []
  const skillEls = childElements(container, 'Skill')
  for (let i = 0; i < skillEls.length; i += 1) {
    const skillEl = skillEls[i]!
    const gems: Poe2Gem[] = []
    for (const gemEl of childElements(skillEl, 'Gem')) {
      const gemId = sanitizePlainText(gemEl.attrs.gemId ?? '', 160).trim()
      const skillId = sanitizePlainText(gemEl.attrs.skillId ?? '', 120).trim()
      const variantId = sanitizePlainText(gemEl.attrs.variantId ?? '', 120).trim()
      const name = sanitizePlainText(gemEl.attrs.nameSpec || skillId || 'Unknown Gem', 120).trim()
      const level = Math.max(0, parseIntOr(gemEl.attrs.level, 1))
      const quality = Math.max(0, parseIntOr(gemEl.attrs.quality, 0))
      const count = Math.max(1, parseIntOr(gemEl.attrs.count, 1))
      const enabled = parseBool(gemEl.attrs.enabled, true)
      const isSupport = isSupportGem(name, gemId, skillId, variantId)
      gems.push({ name, level, quality, enabled, isSupport, count, gemId, skillId, variantId })
    }
    const slot = sanitizePlainText(skillEl.attrs.slot ?? '', 64).trim() || null
    const label = sanitizePlainText(skillEl.attrs.label ?? '', 120).trim()
    groups.push({
      index: i + 1,
      label,
      slot,
      enabled: parseBool(skillEl.attrs.enabled, true),
      includeInFullDps: parseBool(skillEl.attrs.includeInFullDPS, false),
      ...giverOf(skillEl.attrs.source),
      mainActiveSkill: Math.max(1, parseIntOr(skillEl.attrs.mainActiveSkill, 1)),
      gems,
      activeGems: gems.filter((gem) => !gem.isSupport),
      supportGems: gems.filter((gem) => gem.isSupport)
    })
  }
  return groups
}

export function parseSkillsSection(root: XmlElement): {
  sets: Poe2SkillSet[]
  activeSkillSetId: string
} {
  const skillsEl = firstChildElement(root, 'Skills')
  if (!skillsEl) {
    return {
      sets: [{ id: '1', title: 'Default', groups: [] }],
      activeSkillSetId: '1'
    }
  }

  const skillSetEls = childElements(skillsEl, 'SkillSet')
  const sets: Poe2SkillSet[] = []
  if (skillSetEls.length > 0) {
    for (let i = 0; i < skillSetEls.length; i += 1) {
      const setEl = skillSetEls[i]!
      const id = sanitizeKey(setEl.attrs.id) || String(i + 1)
      const title = sanitizePlainText(setEl.attrs.title ?? '', 120).trim() || `Set ${id}`
      sets.push({ id, title, groups: parseSkillGroups(setEl) })
    }
  } else {
    sets.push({ id: '1', title: 'Default', groups: parseSkillGroups(skillsEl) })
  }

  const requestedActive = sanitizeKey(skillsEl.attrs.activeSkillSet)
  const activeSkillSetId =
    requestedActive && sets.some((set) => set.id === requestedActive)
      ? requestedActive
      : sets[0]!.id

  return { sets, activeSkillSetId }
}

function parseConfigEntries(
  container: XmlElement,
  tag: 'Input' | 'Placeholder'
): Poe2ConfigEntry[] {
  const entries: Poe2ConfigEntry[] = []
  for (const el of childElements(container, tag)) {
    const name = sanitizePlainText(el.attrs.name ?? '', 120).trim()
    if (!name) {
      continue
    }
    if (el.attrs.boolean !== undefined) {
      entries.push({ name, value: el.attrs.boolean === 'true' })
    } else if (el.attrs.number !== undefined) {
      const num = Number(el.attrs.number)
      if (Number.isFinite(num)) {
        entries.push({ name, value: num })
      }
    } else if (el.attrs.string !== undefined) {
      entries.push({ name, value: sanitizePlainText(el.attrs.string, 256) })
    }
  }
  return entries
}

function parseConfigCustomModifiers(container: XmlElement): Poe2ConfigSet['customModifiers'] {
  const blocks = childElements(container, 'CustomModifierBlock')
    .filter((block) => parseBool(block.attrs.enabled, true))
    .map((block) => sanitizePlainText(directText(block), MAX_POB_TEXT_CHARS).trim())
    .filter((text) => text.length > 0)
  if (blocks.length === 0) {
    return null
  }
  return {
    trust: 'untrusted-third-party',
    text: sanitizePlainText(blocks.join('\n'), MAX_POB_TEXT_CHARS)
  }
}

export function parseConfigsSection(root: XmlElement): {
  sets: Poe2ConfigSet[]
  activeConfigSetId: string
} {
  const configEl = firstChildElement(root, 'Config')
  if (!configEl) {
    return {
      sets: [{ id: '1', title: 'Default', inputs: [], placeholders: [], customModifiers: null }],
      activeConfigSetId: '1'
    }
  }

  const setEls = childElements(configEl, 'ConfigSet')
  const sets: Poe2ConfigSet[] = []
  if (setEls.length > 0) {
    for (let i = 0; i < setEls.length; i += 1) {
      const setEl = setEls[i]!
      const id = sanitizeKey(setEl.attrs.id) || String(i + 1)
      const title = sanitizePlainText(setEl.attrs.title ?? '', 120).trim() || `Set ${id}`
      sets.push({
        id,
        title,
        inputs: parseConfigEntries(setEl, 'Input'),
        placeholders: parseConfigEntries(setEl, 'Placeholder'),
        customModifiers: parseConfigCustomModifiers(setEl)
      })
    }
  } else {
    sets.push({
      id: '1',
      title: 'Default',
      inputs: parseConfigEntries(configEl, 'Input'),
      placeholders: parseConfigEntries(configEl, 'Placeholder'),
      customModifiers: parseConfigCustomModifiers(configEl)
    })
  }

  const requestedActive = sanitizeKey(configEl.attrs.activeConfigSet)
  const activeConfigSetId =
    requestedActive && sets.some((set) => set.id === requestedActive)
      ? requestedActive
      : sets[0]!.id

  return { sets, activeConfigSetId }
}
