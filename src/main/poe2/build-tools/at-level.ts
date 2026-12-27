import { savedSelection, type BuildSelection, type Poe2Build } from '../../../shared/poe2/build'
import { mainGroupOf } from '../../../shared/poe2/build/main-gem'
import {
  engineSelection,
  phaseAtLevel,
  phasesOf,
  selectionAtLevel
} from '../../../shared/poe2/build/phases'
import { parsePob2Xml } from '../build/pob-parser'
import { engineGroup, one } from '../swap/swap-xml'
import { applyEdits, setAttribute, xmlPlaces } from '../swap/xml-places'

export type TextAndBuild = { readonly xml: string; readonly build: Poe2Build }

/** Which of the file's sets are in use, and at what level. */
export type Stage = {
  readonly selection: BuildSelection
  readonly configSet: string
  readonly level: number
}

export const stageNow = (build: Poe2Build): Stage => ({
  selection: savedSelection(build),
  configSet: build.sets.activeConfigSetId,
  level: build.character.level
})

/** The same text with other sets of its own in use. What the sets hold stays. */
export function withStage(
  { xml, build }: TextAndBuild,
  { selection, configSet, level }: Stage
): TextAndBuild {
  const root = xmlPlaces(xml)
  const chosen = (tag: string, name: string, value: string) => {
    const place = one(root, tag)
    return place ? [setAttribute(xml, place, name, value)] : []
  }
  const switched = applyEdits(xml, [
    ...chosen('Tree', 'activeSpec', String(selection.treeIndex)),
    ...chosen('Skills', 'activeSkillSet', selection.skillSetId),
    ...chosen('Items', 'activeItemSet', selection.itemSetId),
    ...chosen('Config', 'activeConfigSet', configSet)
  ])
  const place = one(xmlPlaces(switched), 'Build')
  const levelled = place
    ? applyEdits(switched, [
        setAttribute(switched, place, 'level', String(level)),
        setAttribute(switched, place, 'characterLevelAutoMode', 'false')
      ])
    : switched
  const text = withMainSkill(levelled, build, selection.skillSetId)
  return { xml: text, build: parsePob2Xml(text, build.source) }
}

/** The file only says the main skill of the gems it was saved with. */
function withMainSkill(xml: string, before: Poe2Build, skillSet: string): string {
  if (skillSet === before.sets.activeSkillSetId) {
    return xml
  }
  const group = mainGroupOf(before, skillSet)
  const engine = group ? engineGroup(xml, group.index) : null
  const place = one(xmlPlaces(xml), 'Build')
  return place && engine !== null
    ? applyEdits(xml, [setAttribute(xml, place, 'mainSocketGroup', String(engine))])
    : xml
}

const stageOfPhase = (build: Poe2Build, selection: BuildSelection, level: number): Stage => ({
  selection,
  configSet: String(engineSelection(build, selection).configSet ?? build.sets.activeConfigSetId),
  level
})

/** The build as somebody of this level plays it: the stage the file has for that level, if any. */
export const atLevel = (made: TextAndBuild, level: number): TextAndBuild =>
  withStage(made, stageOfPhase(made.build, selectionAtLevel(made.build, level), level))

/** The stages after the one of this level, in the order they are played. */
export function laterStages(build: Poe2Build, level: number): readonly Stage[] {
  const phases = phasesOf(build)
  const now = phaseAtLevel(phases, level)
  return now
    ? phases
        .slice(phases.indexOf(now) + 1)
        .map(({ selection, level: from, until }) =>
          stageOfPhase(build, selection, until ?? from ?? build.character.level)
        )
    : []
}
