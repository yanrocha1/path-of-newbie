import { classNameId } from '../class-names'
import type { Poe2CalculatedStats } from '../engine'
import { ITEM_SLOTS } from '../highlight-targets'
import type { GameWords, NameKind } from '../game-language'
import { ofFileSaid } from '../live/sets-told'
import { treeFor, type Poe2CompactTree } from '../tree'
import type { Poe2Build, Poe2BuildItem, Poe2TreeSpec } from './build-types'
import { officialBase, officialGem, officialUnique } from './game-names'
import { calculatedNumbersSummary, UNKNOWN_NAME } from './summary-numbers'
import {
  buildPieces,
  gemsIn,
  markedPoints,
  savedSelection,
  savedStats,
  saidLevel,
  treeIn,
  wornItem,
  type BuildPieces,
  type BuildSelection
} from './build-view'

const SUMMARY_KIND = 'path-of-newbie-build'
const MAX_LINES = 16
const MAX_GEMS = 24
const MAX_SUPPORTS = 6
const MAX_KEYSTONES = 16
const MAX_NOTABLES = 60
const MAX_ASCENDANCY_NODES = 24
export const MAX_SUMMARY_CHARS = 40_000

/** The words item properties are made of. A line with any other word stays out: anyone can write
 *  anything in a build file, and the AI reads what we pass on. */
const PROPERTY_WORDS: ReadonlySet<string> = new Set(
  `a accuracy additional adds ailment ailments against all allies and area armour as at attack attacks attribute
  attributes base bleed bleeding block blocked bonus break buildup burning chance chaos charge
  charges charm charms chill cold companions cooldown cost critical culling curse curses damage
  deal dealt defences deflection dexterity duration during effect elemental enemies energy evasion
  explicit extra faster fire flask flasks freeze from gain gained global hit hits ignite in
  herald heralds increased instant intelligence item items jewel kill leech leeched leeches less level life
  lightning limit local magnitude mana maximum melee minions minion modifiers more movement nearby
  notable of on over per physical passive passives poison power presence projectile projectiles quality radius rage range rarity
  rate rating received recharge recover recovered recovery reduced regenerate regeneration
  resistance resistances second seconds shield shock skill skills slot slots slow socketed speed
  spell spells spirit stagger start strength strike stun suppression taken targets the thorns
  threshold to totem totems trap traps unarmed ward weapon while with you your`.split(/\s+/)
)

/** Of what a file has no place for: nobody knows it, so it must not sound like a lack. */
const NOT_SAID = 'not in the file'

export function isPropertyLine(line: string): boolean {
  return (
    line.length <= 120 &&
    /\d/.test(line) &&
    /^[A-Za-z0-9+\-%.,()/' ]+$/.test(line) &&
    (line.toLowerCase().match(/[a-z']+/g) ?? []).every((word) => PROPERTY_WORDS.has(word))
  )
}

function itemSummary(item: Poe2BuildItem): Record<string, unknown> {
  const lines = item.lines.filter(isPropertyLine).slice(0, MAX_LINES)
  const isUnique = item.rarity === 'UNIQUE' || item.rarity === 'RELIC'
  const leftOut = item.lines.length - lines.length
  return {
    rarity: item.rarity.toLowerCase(),
    base: officialBase(item.base) ?? UNKNOWN_NAME,
    // A rare's name is only decoration, and free text.
    ...(isUnique ? { name: officialUnique(item.name) ?? UNKNOWN_NAME } : {}),
    ...(item.quality === null ? {} : { quality: item.quality }),
    ...(item.corrupted ? { corrupted: true } : {}),
    properties: lines,
    ...(leftOut > 0 ? { propertiesNotShown: leftOut } : {})
  }
}

export type BuildSummaryOptions = {
  readonly selection?: BuildSelection
  readonly calculated?: Poe2CalculatedStats | null
  readonly tree?: Poe2CompactTree | null
}

/** Resolves allocated numeric IDs strictly against our own official tree table (zero XML text). */
function passiveTreeSummary(
  build: Poe2Build,
  spec: Poe2TreeSpec,
  wholeTree: Poe2CompactTree | null | undefined
): Record<string, unknown> {
  const compactTree = wholeTree && treeFor(wholeTree, build.character.ascendancy)
  const base: Record<string, unknown> = {
    version: spec.treeVersion.replace('_', '.'),
    pointsMarkedInFile: markedPoints(spec)
  }
  if (!compactTree || compactTree.version !== spec.treeVersion) {
    return base
  }
  const allocatedIds = new Set([...spec.nodes, ...spec.weaponSet1Nodes, ...spec.weaponSet2Nodes])
  const keystones: string[] = []
  const notables: string[] = []
  const ascendancyNodes: string[] = []
  for (const id of allocatedIds) {
    const node = compactTree.nodes[String(id)]
    if (!node || !node.name) {
      continue
    }
    if (node.kind === 'keystone') {
      keystones.push(node.name)
    } else if (node.ascendancy && (node.kind === 'notable' || node.kind === 'ascendancy-start')) {
      ascendancyNodes.push(node.name)
    } else if (node.kind === 'notable') {
      notables.push(node.name)
    }
  }
  return {
    ...base,
    keystones: keystones.toSorted().slice(0, MAX_KEYSTONES),
    notables: notables.toSorted().slice(0, MAX_NOTABLES),
    ...(ascendancyNodes.length > 0
      ? { ascendancyNodes: ascendancyNodes.toSorted().slice(0, MAX_ASCENDANCY_NODES) }
      : {}),
    ...ofFileSaid(build, compactTree, spec),
    ...(notables.length > MAX_NOTABLES ? { notablesNotShown: notables.length - MAX_NOTABLES } : {})
  }
}

/** What the AI is told of the build, made only of fields we read: no notes, set titles, labels,
 *  custom modifiers, file name or link. */
export function buildSummary(build: Poe2Build, options?: BuildSummaryOptions): string {
  const selection = options?.selection ?? savedSelection(build)
  const calculated = options?.calculated ?? null
  const { character } = build
  const tree = treeIn(build, selection.treeIndex)
  // The engine always has a class, also when the file tells none.
  const effectiveClass =
    build.source.kind === 'planner'
      ? character.className
      : calculated?.phase.className || character.className
  const effectiveAscendancy = calculated?.phase.ascendancy || character.ascendancy
  const noAscendancy =
    build.source.kind !== 'planner'
      ? 'none yet'
      : build.source.plan.ascendancy === 'unknown'
        ? UNKNOWN_NAME
        : NOT_SAID
  const effectiveLevel = calculated?.phase.level ?? character.level
  const ascendancy = classNameId(effectiveAscendancy)
  const fromPlanner = build.source.kind === 'planner'
  const itemsOfTheBuild = ITEM_SLOTS.flatMap((slot) => {
    const item = wornItem(build, selection, slot)
    return item ? [{ target: `item:${slot}`, ...itemSummary(item) }] : []
  })
  const otherSet = selection.weaponSet === 1 ? 2 : 1
  // With no target: the screen may be showing the first pair.
  const otherWeapons = (['weapon', 'offhand'] as const).flatMap((slot) => {
    const item = wornItem(build, { ...selection, weaponSet: otherSet }, slot)
    return item ? [{ place: slot, ...itemSummary(item) }] : []
  })
  const allGems = gemsIn(build, selection.skillSetId)
  const gems = allGems.slice(0, MAX_GEMS).map((gem) => ({
    target: `gem:${gem.id}`,
    name: officialGem(gem.name) ?? UNKNOWN_NAME,
    ...(fromPlanner ? {} : { level: gem.level, quality: gem.quality }),
    ...(gem.enabled ? {} : { turnedOff: true }),
    supports: gem.supports.slice(0, MAX_SUPPORTS).map((name) => officialGem(name) ?? UNKNOWN_NAME)
  }))
  return JSON.stringify({
    kind: SUMMARY_KIND,
    class: classNameId(effectiveClass) ?? UNKNOWN_NAME,
    ascendancy: ascendancy ?? (effectiveAscendancy === 'None' ? noAscendancy : UNKNOWN_NAME),
    level: saidLevel(build) === null ? NOT_SAID : effectiveLevel,
    ...(fromPlanner
      ? {
          fromGamePlannerFile: {
            notInFile: ['character level', 'gem levels and quality', 'items other than uniques'],
            numbersAreForLevel: effectiveLevel,
            uniquesAreShownWithTheirRanges: true
          }
        }
      : {}),
    ...(calculated
      ? {
          calculatedNumbers: {
            ...calculatedNumbersSummary(calculated),
            // They come from the items, which that file does not have.
            ...(fromPlanner ? { resistances: NOT_SAID, totalEhp: NOT_SAID } : {})
          }
        }
      : { numbersSavedInFile: savedStats(build, selection) }),
    itemsThePlayerWears: 'not in this data',
    itemsOfTheBuild,
    ...(otherWeapons.length > 0 ? { itemsOfTheBuildInTheOtherWeaponSet: otherWeapons } : {}),
    gems,
    ...(allGems.length > gems.length ? { gemsNotShown: allGems.length - gems.length } : {}),
    ...(tree ? { passiveTree: passiveTreeSummary(build, tree, options?.tree) } : {})
  })
}

type ToldNames = {
  itemsOfTheBuild?: readonly { base?: string; name?: string }[]
  itemsOfTheBuildInTheOtherWeaponSet?: readonly { base?: string; name?: string }[]
  gems?: readonly { name?: string; supports?: readonly string[] }[]
  passiveTree?: { keystones?: string[]; notables?: string[]; ascendancyNodes?: string[] }
}

/** The same summary with the name each piece has in the player's game, once each. The names come from
 *  the game's own texts, never from the file; one without a translation is simply not there. */
export function withGameNames(summary: string, words: GameWords): string {
  if (words.language === 'en') {
    return summary
  }
  const told = JSON.parse(summary) as ToldNames
  const { keystones = [], notables = [], ascendancyNodes = [] } = told.passiveTree ?? {}
  const said: readonly (readonly [NameKind, string | undefined])[] = [
    ...[
      ...(told.itemsOfTheBuild ?? []),
      ...(told.itemsOfTheBuildInTheOtherWeaponSet ?? [])
    ].flatMap(({ base, name }) => [['bases', base] as const, ['uniques', name] as const]),
    ...(told.gems ?? []).flatMap(({ name, supports = [] }) =>
      [name, ...supports].map((gem) => ['gems', gem] as const)
    ),
    ...[...keystones, ...notables, ...ascendancyNodes].map((point) => ['points', point] as const)
  ]
  const namesInGame = Object.fromEntries(
    said.flatMap(([kind, english]) => {
      const name = english === undefined ? undefined : words.name(kind, english)
      return english === undefined || name === english ? [] : [[english, name]]
    })
  )
  const named = JSON.stringify({ ...told, namesInGame })
  return Object.keys(namesInGame).length === 0 || named.length > MAX_SUMMARY_CHARS ? summary : named
}

/** Changes whenever the summary does; the conversation and the launch compare it. */
export function summaryKey(summary: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < summary.length; index += 1) {
    hash = Math.imul(hash ^ summary.charCodeAt(index), 0x01000193)
  }
  return `${(hash >>> 0).toString(36)}-${summary.length.toString(36)}`
}

/** The saved summary, only while it is ours and of the build the player's choices name. */
export function readSummary(raw: string | null, key: string): string | null {
  if (!raw || raw.length > MAX_SUMMARY_CHARS || summaryKey(raw) !== key) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    const ours =
      parsed && typeof parsed === 'object' && 'kind' in parsed && parsed.kind === SUMMARY_KIND
    // Escaped, so no text can close the block it is put in.
    return ours ? JSON.stringify(parsed).replace(/</g, '\\u003c') : null
  } catch {
    return null
  }
}

export type SummarisedBuild = { summary: string; key: string; pieces: BuildPieces }

export function summariseBuild(build: Poe2Build, options?: BuildSummaryOptions): SummarisedBuild {
  const summary = buildSummary(build, options)
  return { summary, key: summaryKey(summary), pieces: buildPieces(build) }
}
