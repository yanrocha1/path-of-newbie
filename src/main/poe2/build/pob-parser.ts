import {
  isPoe2TreeVersion,
  POE2_TARGET_VERSIONS,
  Poe2BuildError,
  type Poe2Build,
  type Poe2BuildCharacter,
  type Poe2BuildItem,
  type Poe2BuildSource,
  type Poe2ItemSet,
  type Poe2TreeSpec,
  type Poe2TreeVersion
} from '../../../shared/poe2/build'
import { MAX_BUILD_ITEM_CHARS, MAX_POB_TEXT_CHARS } from './build-limits'
import { decodePobCode, validateRawPobXml } from './pob-decode'
import { sanitizeKey, sanitizePlainText } from './pob-item-parser'
import {
  parseConfigsSection,
  parseIntOr,
  parseItemsSection,
  parseSkillsSection
} from './pob-sections-parser'
import {
  childElements,
  directText,
  firstChildElement,
  parseSafeXml,
  type XmlElement
} from './safe-xml'

function parseNodeIdList(raw: string | undefined): number[] {
  if (!raw) {
    return []
  }
  const out: number[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) {
      continue
    }
    const id = Number.parseInt(trimmed, 10)
    if (Number.isInteger(id) && id >= 0) {
      out.push(id)
    }
  }
  return out
}

function isLikelyPoe1Version(version: string): boolean {
  const match = version.match(/^(\d+)_/)
  if (!match) {
    return false
  }
  return Number.parseInt(match[1]!, 10) >= 2
}

function validateTargetVersion(targetVersion: string | undefined): string {
  if (!targetVersion) {
    return '0_1'
  }
  if (isLikelyPoe1Version(targetVersion)) {
    throw new Poe2BuildError('poe1-build', `PoE 1 targetVersion ${targetVersion}`)
  }
  if (!(POE2_TARGET_VERSIONS as readonly string[]).includes(targetVersion)) {
    throw new Poe2BuildError('unknown-version', `unknown targetVersion ${targetVersion}`)
  }
  return targetVersion
}

function validateTreeVersion(treeVersion: string | undefined): Poe2TreeVersion {
  if (!treeVersion) {
    return '0_1'
  }
  if (isLikelyPoe1Version(treeVersion)) {
    throw new Poe2BuildError('poe1-build', `PoE 1 treeVersion ${treeVersion}`)
  }
  if (!isPoe2TreeVersion(treeVersion)) {
    throw new Poe2BuildError('unknown-version', `unknown treeVersion ${treeVersion}`)
  }
  return treeVersion
}

function parseCharacterAndSavedStats(root: XmlElement): {
  character: Poe2BuildCharacter
  savedStats: Record<string, number>
} {
  const buildEl = firstChildElement(root, 'Build')
  if (!buildEl) {
    throw new Poe2BuildError('invalid-code', 'missing <Build> element')
  }
  const targetVersion = validateTargetVersion(buildEl.attrs.targetVersion)
  const className = sanitizePlainText(buildEl.attrs.className ?? '', 64).trim()
  const ascendancy = sanitizePlainText(buildEl.attrs.ascendClassName ?? 'None', 64).trim() || 'None'
  const level = Math.max(1, Math.min(100, parseIntOr(buildEl.attrs.level, 1)))
  const mainSocketGroup = Math.max(1, parseIntOr(buildEl.attrs.mainSocketGroup, 1))

  const savedStats: Record<string, number> = {}
  for (const statEl of childElements(buildEl, 'PlayerStat')) {
    const name = sanitizeKey(statEl.attrs.stat)
    const rawValue = statEl.attrs.value
    if (!name || rawValue === undefined) {
      continue
    }
    const num = Number(rawValue)
    if (Number.isFinite(num)) {
      savedStats[name] = num
    }
  }

  return {
    character: { className, ascendancy, level, mainSocketGroup, targetVersion },
    savedStats
  }
}

function parseTreesSection(root: XmlElement): { specs: Poe2TreeSpec[]; activeTreeIndex: number } {
  const treeEl = firstChildElement(root, 'Tree')
  if (!treeEl) {
    return { specs: [], activeTreeIndex: 1 }
  }

  const specEls = childElements(treeEl, 'Spec')
  const specs: Poe2TreeSpec[] = []
  for (let i = 0; i < specEls.length; i += 1) {
    const specEl = specEls[i]!
    const treeVersion = validateTreeVersion(specEl.attrs.treeVersion)
    const title = sanitizePlainText(specEl.attrs.title ?? '', 160).trim() || `Spec ${i + 1}`
    const classId = parseIntOr(specEl.attrs.classId, 0)
    const ascendClassId = parseIntOr(specEl.attrs.ascendClassId, 0)
    const nodes = parseNodeIdList(specEl.attrs.nodes)

    const ws1El = firstChildElement(specEl, 'WeaponSet1')
    const ws2El = firstChildElement(specEl, 'WeaponSet2')
    const overridesEl = firstChildElement(specEl, 'Overrides')
    const attrEl = overridesEl ? firstChildElement(overridesEl, 'AttributeOverride') : undefined

    const sockets: Record<string, string> = {}
    const socketsEl = firstChildElement(specEl, 'Sockets')
    if (socketsEl) {
      for (const socketEl of childElements(socketsEl, 'Socket')) {
        const nodeId = sanitizeKey(socketEl.attrs.nodeId)
        const itemId = sanitizeKey(socketEl.attrs.itemId)
        if (nodeId && itemId && itemId !== '0') {
          sockets[nodeId] = itemId
        }
      }
    }

    specs.push({
      index: i + 1,
      title,
      treeVersion,
      classId,
      ascendClassId,
      nodes,
      weaponSet1Nodes: parseNodeIdList(ws1El?.attrs.nodes),
      weaponSet2Nodes: parseNodeIdList(ws2El?.attrs.nodes),
      attributeOverrides: {
        str: parseNodeIdList(attrEl?.attrs.strNodes),
        dex: parseNodeIdList(attrEl?.attrs.dexNodes),
        int: parseNodeIdList(attrEl?.attrs.intNodes)
      },
      sockets
    })
  }

  const requested = parseIntOr(treeEl.attrs.activeSpec, 1)
  const activeTreeIndex =
    specs.length > 0 && requested >= 1 && requested <= specs.length ? requested : 1

  return { specs, activeTreeIndex }
}

/** Counts every item each time a set wears it, as the saved build repeats it, before anything is copied. */
function assertItemsFit(
  sets: readonly Poe2ItemSet[],
  catalog: ReadonlyMap<string, Poe2BuildItem>,
  treeSockets: Readonly<Record<string, string>>
): void {
  const sizes = new Map<Poe2BuildItem, number>()
  const sizeOf = (item: Poe2BuildItem | undefined): number => {
    if (!item) {
      return 0
    }
    const known = sizes.get(item)
    if (known !== undefined) {
      return known
    }
    // Every line is kept twice: by its kind and in the full list.
    const lines = item.lines.reduce((sum, line) => sum + 2 * (line.length + 8), 0)
    const size = 256 + item.name.length + item.base.length + lines
    sizes.set(item, size)
    return size
  }
  const treeSize = Object.values(treeSockets).reduce((sum, id) => sum + sizeOf(catalog.get(id)), 0)
  let total = treeSize * sets.length
  for (const set of sets) {
    for (const item of [...Object.values(set.slots), ...Object.values(set.jewelSockets)]) {
      total += sizeOf(item)
    }
  }
  if (total > MAX_BUILD_ITEM_CHARS) {
    throw new Poe2BuildError('too-large', 'items repeated across sets exceed size limit')
  }
}

/** Parses an already-uncompressed Path of Building 2 XML string into a safe Poe2Build. */
export function parsePob2Xml(rawXml: string, source: Poe2BuildSource): Poe2Build {
  const validated = validateRawPobXml(rawXml)
  const root = parseSafeXml(validated)

  if (root.tag === 'PathOfBuilding') {
    throw new Poe2BuildError('poe1-build', 'root tag is <PathOfBuilding> (PoE 1)')
  }
  if (root.tag !== 'PathOfBuilding2') {
    throw new Poe2BuildError('invalid-code', `unexpected XML root <${root.tag}>`)
  }

  const { character, savedStats } = parseCharacterAndSavedStats(root)
  const items = parseItemsSection(root)
  const skills = parseSkillsSection(root)
  const trees = parseTreesSection(root)
  const configs = parseConfigsSection(root)

  const activeTree = trees.specs[trees.activeTreeIndex - 1]
  assertItemsFit(items.sets, items.catalog, activeTree?.sockets ?? {})
  const enrichedItemSets: Poe2ItemSet[] = items.sets.map((itemSet) => {
    if (!activeTree || Object.keys(activeTree.sockets).length === 0) {
      return itemSet
    }
    const mergedJewels: Record<string, Poe2BuildItem> = { ...itemSet.jewelSockets }
    for (const [nodeId, itemId] of Object.entries(activeTree.sockets)) {
      if (!mergedJewels[nodeId]) {
        const jewel = items.catalog.get(itemId)
        if (jewel) {
          mergedJewels[nodeId] = jewel
        }
      }
    }
    return { ...itemSet, jewelSockets: mergedJewels }
  })

  const notesEl = firstChildElement(root, 'Notes')
  const notesText = notesEl ? sanitizePlainText(directText(notesEl), MAX_POB_TEXT_CHARS).trim() : ''

  return {
    schemaVersion: 1,
    source,
    character,
    sets: {
      items: enrichedItemSets,
      activeItemSetId: items.activeItemSetId,
      skills: skills.sets,
      activeSkillSetId: skills.activeSkillSetId,
      trees: trees.specs,
      activeTreeIndex: trees.activeTreeIndex,
      configs: configs.sets,
      activeConfigSetId: configs.activeConfigSetId
    },
    savedFileStats: {
      kind: 'saved-in-file',
      calculatedNow: false,
      stats: savedStats
    },
    notes: {
      trust: 'untrusted-third-party',
      text: notesText
    }
  }
}

/** Decodes and parses a pasted or downloaded Path of Building 2 code string. */
export function parsePob2Code(rawCode: string, source: Poe2BuildSource): Poe2Build {
  const xml = decodePobCode(rawCode)
  return parsePob2Xml(xml, source)
}
