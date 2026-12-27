import type { PartReach, Poe2BuildPart } from './build-parts'
import type { Poe2PlannerPlan } from './planner-plan'

/** Supported Path of Building (PoE 2) passive tree versions (from PoB GameVersions.lua). */
export const POE2_TREE_VERSIONS = ['0_1', '0_2', '0_3', '0_4', '0_5', '1_0'] as const
export type Poe2TreeVersion = (typeof POE2_TREE_VERSIONS)[number]

/** Supported Path of Building (PoE 2) build target versions. */
export const POE2_TARGET_VERSIONS = ['0_0', '0_1'] as const

/** Verified build-sharing sites accepted for link import. */
export const POE2_BUILD_SITE_IDS = [
  'pobb.in',
  'maxroll.gg',
  'poe.ninja',
  'poe2db.tw',
  'pastebin.com',
  'pob.codes',
  'pastebinp.com',
  'rentry.co'
] as const
export type Poe2BuildSiteId = (typeof POE2_BUILD_SITE_IDS)[number]

export type Poe2BuildSource =
  | { readonly kind: 'code'; readonly importedAt: string }
  | { readonly kind: 'file'; readonly importedAt: string; readonly fileName: string }
  | {
      readonly kind: 'link'
      readonly importedAt: string
      readonly site: Poe2BuildSiteId
      readonly url: string
    }
  | {
      /** A .build file of the game's own planner. It never says the character's level, nor the
       *  gems': the build holds the ones it is calculated with, and screens must not show them. */
      readonly kind: 'planner'
      readonly importedAt: string
      readonly fileName: string
      readonly plan: Poe2PlannerPlan
      /** The phases of the guide in it, each from a file of its own; missing in one saved before. */
      readonly parts?: readonly Poe2BuildPart[]
      /** Where it ends, when it does not go to the end of the game. */
      readonly reach?: PartReach | null
      /** What to call one of several files, by the address of their guide. */
      readonly title?: string
      /** The file of the one phase left in it, when it is not the one it is known by. */
      readonly renamed?: string
      /** The page that gave the files; missing when it is not known. */
      readonly guide?: string
    }

/** Plain text authored by a third party (never HTML, commands, file paths, or AI instructions). */
export type Poe2ThirdPartyText = {
  readonly trust: 'untrusted-third-party'
  readonly text: string
}

export type Poe2ItemRarity = 'NORMAL' | 'MAGIC' | 'RARE' | 'UNIQUE' | 'RELIC' | 'UNKNOWN'

export type Poe2BuildItem = {
  readonly id: string
  readonly name: string
  readonly base: string
  readonly rarity: Poe2ItemRarity
  readonly itemLevel: number | null
  readonly levelReq: number | null
  readonly quality: number | null
  readonly corrupted: boolean
  readonly enchantLines: readonly string[]
  readonly runeLines: readonly string[]
  readonly implicitLines: readonly string[]
  readonly explicitLines: readonly string[]
  /** All modifier lines in display order, stripped of internal PoB markup. */
  readonly lines: readonly string[]
  /** What the item's own header says; missing in a build an older version of the app saved. */
  readonly header?: Poe2ItemHeader
}

/** Numbers of the item as it is, modifiers and quality included. A missing one was not written. */
export type Poe2ItemHeader = {
  readonly armour?: number
  readonly evasion?: number
  readonly energyShield?: number
  readonly ward?: number
  readonly spirit?: number
  readonly sockets?: number
  readonly mirrored?: boolean
}

export type Poe2ItemSet = {
  readonly id: string
  readonly title: string
  readonly weaponSet: number
  /** Equipped items keyed by PoB slot name (e.g. "Weapon 1", "Helmet", "Ring 1", "Flask 1", "Charm 1"). */
  readonly slots: Readonly<Record<string, Poe2BuildItem>>
  /** Socketed jewels keyed by passive tree node ID. */
  readonly jewelSockets: Readonly<Record<string, Poe2BuildItem>>
  /** Socketed runes keyed by PoB rune slot name (e.g. "Helmet Rune #1"). */
  readonly runes: Readonly<Record<string, string>>
}

export type Poe2Gem = {
  readonly name: string
  readonly level: number
  readonly quality: number
  readonly enabled: boolean
  readonly isSupport: boolean
  readonly count: number
  readonly gemId: string
  readonly skillId: string
  readonly variantId: string
}

export type Poe2SkillGroup = {
  readonly index: number
  readonly label: string
  readonly slot: string | null
  readonly enabled: boolean
  readonly includeInFullDps: boolean
  /** Given by what is worn or by the tree, never by a gem of the person's. Missing in a gem's. */
  readonly givenBy?: 'item' | 'ascendancy'
  readonly mainActiveSkill: number
  readonly gems: readonly Poe2Gem[]
  readonly activeGems: readonly Poe2Gem[]
  readonly supportGems: readonly Poe2Gem[]
}

export type Poe2SkillSet = {
  readonly id: string
  readonly title: string
  readonly groups: readonly Poe2SkillGroup[]
}

export type Poe2TreeAttributeOverrides = {
  readonly str: readonly number[]
  readonly dex: readonly number[]
  readonly int: readonly number[]
}

export type Poe2TreeSpec = {
  /** 1-based spec index matching PoB's activeSpec attribute. */
  readonly index: number
  readonly title: string
  readonly treeVersion: Poe2TreeVersion
  readonly classId: number
  readonly ascendClassId: number
  readonly nodes: readonly number[]
  readonly weaponSet1Nodes: readonly number[]
  readonly weaponSet2Nodes: readonly number[]
  readonly attributeOverrides: Poe2TreeAttributeOverrides
  /** Jewel item IDs socketed in tree nodes, keyed by node ID. */
  readonly sockets: Readonly<Record<string, string>>
}

export type Poe2ConfigEntry = {
  readonly name: string
  readonly value: boolean | number | string
}

export type Poe2ConfigSet = {
  readonly id: string
  readonly title: string
  readonly inputs: readonly Poe2ConfigEntry[]
  readonly placeholders: readonly Poe2ConfigEntry[]
  readonly customModifiers: Poe2ThirdPartyText | null
}

/** Numbers copied from <PlayerStat> inside the file. They may be stale and are NEVER live calculations. */
export type Poe2SavedFileStats = {
  readonly kind: 'saved-in-file'
  readonly calculatedNow: false
  readonly stats: Readonly<Record<string, number>>
}

export type Poe2BuildCharacter = {
  readonly className: string
  readonly ascendancy: string
  readonly level: number
  readonly mainSocketGroup: number
  readonly targetVersion: string
}

export type Poe2BuildSets = {
  readonly items: readonly Poe2ItemSet[]
  readonly activeItemSetId: string
  readonly skills: readonly Poe2SkillSet[]
  readonly activeSkillSetId: string
  readonly trees: readonly Poe2TreeSpec[]
  /** 1-based index into `trees` (matches PoB's `activeSpec`). */
  readonly activeTreeIndex: number
  readonly configs: readonly Poe2ConfigSet[]
  readonly activeConfigSetId: string
}

/** Single unified Path of Exile 2 build contract delivered from main to screens. */
export type Poe2Build = {
  readonly schemaVersion: 1
  readonly source: Poe2BuildSource
  readonly character: Poe2BuildCharacter
  readonly sets: Poe2BuildSets
  /** Stale-prone numbers saved inside the PoB XML; never present as calculated now. */
  readonly savedFileStats: Poe2SavedFileStats
  /** Author notes, explicitly tagged as untrusted third-party text. */
  readonly notes: Poe2ThirdPartyText
}

export function isPoe2TreeVersion(value: string): value is Poe2TreeVersion {
  return (POE2_TREE_VERSIONS as readonly string[]).includes(value)
}

export function isPoe2Build(value: unknown): value is Poe2Build {
  if (!value || typeof value !== 'object') {
    return false
  }
  const candidate = value as Partial<Poe2Build>
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.source === 'object' &&
    candidate.source !== null &&
    typeof candidate.character === 'object' &&
    candidate.character !== null &&
    typeof candidate.sets === 'object' &&
    candidate.sets !== null &&
    Array.isArray(candidate.sets?.items) &&
    Array.isArray(candidate.sets.skills) &&
    Array.isArray(candidate.sets.trees) &&
    candidate.savedFileStats?.kind === 'saved-in-file' &&
    candidate.savedFileStats.calculatedNow === false &&
    candidate.notes?.trust === 'untrusted-third-party'
  )
}
