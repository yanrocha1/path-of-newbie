import { rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  savedSelection,
  type BuildSelection,
  type Poe2Build,
  type Poe2TreeVersion
} from '../../../shared/poe2/build'
import { buildSummary, summaryKey } from '../../../shared/poe2/build/build-summary'
import { otherMainPlace } from '../../../shared/poe2/build/main-gem'
import { COMPANION_BUILD_FILE } from '../../../shared/poe2/companion-choices'
import type { Poe2CalculatedStats, Poe2PhaseSelection } from '../../../shared/poe2/engine'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { ensureCompanionFolder } from '../companion-folder'

const COMPANION_FOLDER_NAME = 'floating-workspace'

export function phaseSelectionKey(selection: Poe2PhaseSelection): string {
  return [
    selection.spec ?? '',
    selection.itemSet ?? '',
    selection.weaponSet ?? '',
    selection.skillSet ?? '',
    selection.configSet ?? '',
    selection.level ?? '',
    selection.mainSocketGroup ?? ''
  ].join(':')
}

/** The item set a stage's key names; null when it is the one the file was saved with. */
export function itemSetInPhaseKey(phaseKey: string): string | null {
  return phaseKey.split(':')[1] || null
}

export function defaultPhaseFromBuild(build: Poe2Build): Poe2PhaseSelection {
  const itemSet = Number.parseInt(build.sets.activeItemSetId, 10)
  const skillSet = Number.parseInt(build.sets.activeSkillSetId, 10)
  const configSet = Number.parseInt(build.sets.activeConfigSetId, 10)
  const activeItemSetObj = build.sets.items.find((s) => s.id === build.sets.activeItemSetId)
  return {
    spec: build.sets.activeTreeIndex,
    itemSet: Number.isInteger(itemSet) && itemSet > 0 ? itemSet : 1,
    weaponSet: activeItemSetObj?.weaponSet === 2 ? 2 : 1,
    skillSet: Number.isInteger(skillSet) && skillSet > 0 ? skillSet : 1,
    configSet: Number.isInteger(configSet) && configSet > 0 ? configSet : 1,
    level: build.character.level,
    mainSocketGroup: otherMainPlace(build) ?? build.character.mainSocketGroup
  }
}

export function buildSelectionFromPhase(
  build: Poe2Build,
  phase: Poe2PhaseSelection,
  calculated: Poe2CalculatedStats
): BuildSelection {
  const base = savedSelection(build)
  const itemSetId = String(phase.itemSet ?? calculated.phase.activeItemSet)
  const skillSetId = String(phase.skillSet ?? calculated.phase.activeSkillSet)
  const treeIndex = phase.spec ?? calculated.phase.activeSpec
  const itemSetObj = build.sets.items.find((s) => s.id === itemSetId)
  const weaponSet =
    phase.weaponSet ?? calculated.phase.activeWeaponSet ?? (itemSetObj?.weaponSet === 2 ? 2 : 1)
  return {
    itemSetId: itemSetObj ? itemSetId : base.itemSetId,
    weaponSet: weaponSet === 2 ? 2 : 1,
    skillSetId: build.sets.skills.some((s) => s.id === skillSetId) ? skillSetId : base.skillSetId,
    treeIndex: treeIndex >= 1 && treeIndex <= build.sets.trees.length ? treeIndex : base.treeIndex
  }
}

/** True only when both the requested and calculated stages match the character's saved build stage. */
export function isSavedBuildPhase(
  build: Poe2Build,
  phase: Poe2PhaseSelection,
  calculated: Poe2CalculatedStats
): boolean {
  const saved = savedSelection(build)
  const reqTree = phase.spec ?? calculated.phase.activeSpec
  const reqItemSet = String(phase.itemSet ?? calculated.phase.activeItemSet)
  const reqSkillSet = String(phase.skillSet ?? calculated.phase.activeSkillSet)
  const reqWeaponSet = phase.weaponSet ?? calculated.phase.activeWeaponSet ?? 1
  if (phase.level !== undefined && phase.level !== build.character.level) {
    return false
  }
  return (
    reqTree === saved.treeIndex &&
    calculated.phase.activeSpec === saved.treeIndex &&
    reqItemSet === saved.itemSetId &&
    String(calculated.phase.activeItemSet) === saved.itemSetId &&
    reqSkillSet === saved.skillSetId &&
    String(calculated.phase.activeSkillSet) === saved.skillSetId &&
    reqWeaponSet === saved.weaponSet &&
    (calculated.phase.activeWeaponSet ?? 1) === saved.weaponSet
  )
}

/**
 * Updates `build-summary.json` ONLY for the character's saved phase so inspecting another phase
 * or weapon set never alters what the AI knows. Never writes `app-preferences.json` — the renderer
 * preferences store is the single writer of `app-preferences.json`, avoiding concurrent-write loss.
 */
export async function syncCompanionCalculatedSummary(args: {
  readonly userDataDir: string
  readonly build: Poe2Build
  readonly phase: Poe2PhaseSelection
  readonly calculated: Poe2CalculatedStats
  readonly loadTree: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
  /** False once another build arrived, and the file is of that one. */
  readonly isLatest?: () => boolean
}): Promise<string | null> {
  try {
    if (!isSavedBuildPhase(args.build, args.phase, args.calculated)) {
      return null
    }
    const selection = savedSelection(args.build)
    const spec = args.build.sets.trees[selection.treeIndex - 1]
    const tree = spec ? await args.loadTree(spec.treeVersion) : null
    const summary = buildSummary(args.build, {
      selection,
      calculated: args.calculated,
      tree
    })
    const key = summaryKey(summary)
    const companionDir = await ensureCompanionFolder(
      path.join(args.userDataDir, COMPANION_FOLDER_NAME),
      args.userDataDir
    )
    if (args.isLatest?.() === false) {
      return null
    }
    const summaryPath = path.join(companionDir, COMPANION_BUILD_FILE)
    const tmpSummary = `${summaryPath}.tmp`
    await writeFile(tmpSummary, summary, 'utf8')
    await rename(tmpSummary, summaryPath)
    return key
  } catch {
    return null
  }
}
