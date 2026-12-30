import { create } from 'zustand'
import { LATE_MS } from './late'
import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import {
  savedSelection,
  treeIn,
  type BuildSelection
} from '../../../../shared/poe2/build/build-view'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { keepBuildSummary, savePreferences } from '../preferences/preferences-store'
import { treeOf } from '../tree/use-tree-data'
import { engineSelection } from '../../../../shared/poe2/build/phases'

export {
  damageOfSame,
  shownDamageOf,
  shownDamageSkill,
  shownNumbers,
  numberFacts,
  type NumberFacts,
  type DamageOf,
  type DamageSkill
} from '../../../../shared/poe2/engine/shown-numbers'

export type Calculated = {
  /** The stage the numbers belong to; any other stage must not show them. */
  of: string | null
  stats: Poe2CalculatedStats | null
  working: boolean
  /** The PC had too little memory free: the one reason the person can do something about. */
  isShortOfMemory: boolean
  /** The engine was asked and gave no numbers. */
  isFailed: boolean
  /** The last numbers of a build, to stay on the screen until the next ones come. */
  last?: {
    readonly buildKey: string
    /** Of the other weapons the numbers are others. */
    readonly weaponSet?: BuildSelection['weaponSet']
    readonly stats: Poe2CalculatedStats
  } | null
}

export const NOTHING: Calculated = {
  of: null,
  stats: null,
  working: false,
  isShortOfMemory: false,
  isFailed: false,
  last: null
}

/** The numbers the engine worked out for the stage on the screen. */
export const useCalculated = create<Calculated>(() => NOTHING)

/** Names a stage of one build, second set of weapons included. */
export function stageKey(buildKey: string, selection: BuildSelection): string {
  const { treeIndex, itemSetId, skillSetId, weaponSet } = selection
  return [buildKey, treeIndex, itemSetId, skillSetId, weaponSet].join(':')
}

/** Tells the AI the numbers of the stage the player is in. Looking at another one changes nothing
 *  for the AI; the files are written again because the engine leaves the looked-at stage there. */
async function tellAi(
  build: Poe2Build,
  selection: BuildSelection,
  stats: Poe2CalculatedStats
): Promise<void> {
  const saved = savedSelection(build)
  if (stageKey('', saved) === stageKey('', selection)) {
    const spec = treeIn(build, saved.treeIndex)
    const tree = spec && (await treeOf(spec.treeVersion))
    keepBuildSummary(summariseBuild(build, { calculated: stats, tree }).summary)
  }
  await savePreferences()
}

let latest = 0

/** Asks for the numbers of a stage. Whatever fails leaves them as not calculated. */
export async function calculate(
  buildKey: string,
  build: Poe2Build,
  selection: BuildSelection
): Promise<void> {
  const turn = ++latest
  const of = stageKey(buildKey, selection)
  const asked = engineSelection(build, selection)
  const { last } = useCalculated.getState()
  useCalculated.setState({
    ...NOTHING,
    of,
    working: true,
    last: last?.buildKey === buildKey ? last : null
  })
  const late = setTimeout(() => {
    if (turn === latest) {
      useCalculated.setState({ working: false, isFailed: true })
    }
  }, LATE_MS)
  let isShortOfMemory = false
  let isAsked = true
  let stats: Poe2CalculatedStats | null = null
  try {
    // The engine works with the weapons the file has in hand, not with the other pair.
    const savedWeapons = build.sets.items.find((set) => set.id === selection.itemSetId)?.weaponSet
    const inHand = selection.weaponSet === (savedWeapons === 2 ? 2 : 1)
    isAsked = inHand
    const result = inHand ? await window.api.poe2Engine.selectPhase(asked) : null
    isShortOfMemory = result?.status === 'not-calculated' && result.reason === 'low-memory'
    if (
      result?.status === 'calculated' &&
      result.stats.phase.activeSpec === asked.spec &&
      result.stats.phase.activeItemSet === asked.itemSet &&
      result.stats.phase.activeSkillSet === asked.skillSet
    ) {
      stats = result.stats
    }
  } catch (error) {
    console.error('[poe2] the numbers were not calculated', error)
  }
  clearTimeout(late)
  if (turn !== latest) {
    return
  }
  useCalculated.setState({
    of,
    stats,
    ...(stats && { last: { buildKey, stats } }),
    working: false,
    isShortOfMemory,
    isFailed: isAsked && !stats
  })
  if (stats) {
    await tellAi(build, selection, stats).catch((error: unknown) => {
      console.error('[poe2] the numbers were not saved for the conversation', error)
    })
  }
}

export function forgetCalculated(): void {
  latest += 1
  useCalculated.setState(NOTHING)
}
