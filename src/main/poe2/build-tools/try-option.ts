import type { Poe2Build } from '../../../shared/poe2/build'
import { parsePob2Xml } from '../build/pob-parser'
import { engineGroup } from '../swap/swap-xml'
import { penaltySet, type ChangeSources } from './apply-changes'
import { atLevel, stageNow } from './at-level'
import { changeOnward } from './change-onward'
import type { buildChooser, ChosenBuild } from './choose-build'
import type { Drafts, MadeChange } from './drafts'
import type { NameSources } from './engine-names'
import { measuredOr } from './engine-says'
import { itemsTaken } from './item-changes'
import type { BuildMeasurer, MeasuredBuild, SupportToCheck } from './measure-build'
import type { BuildOption } from './read-changes'
import { measuredBeside } from './main-skill-said'
import type { MeasuredOption } from './told-numbers'
import { ToolRefused } from './tool-refused'

type OptionParts = {
  readonly choose: ReturnType<typeof buildChooser>
  readonly names: () => Promise<Omit<NameSources, 'tree'>>
  readonly readTree: ChangeSources['readTree']
  readonly measurer: BuildMeasurer
  readonly drafts: Drafts
}
type OptionToTry = {
  readonly option: BuildOption
  readonly from: ChosenBuild
  /** The stage to play it at; null for the one the file was saved with. */
  readonly level: number | null
  readonly before: MeasuredBuild
  readonly sessionId: string
}

/** The build as it is played at a level, which remembers the stage it was saved with. */
export function playedAt(chosen: ChosenBuild, level: number | null): ChosenBuild {
  if (level === null) {
    return chosen
  }
  if (chosen.of === 'person') {
    throw new ToolRefused('The player is measured at their own level: leave "level" out.')
  }
  const { origin } = chosen
  return {
    ...chosen,
    ...atLevel(chosen, level),
    saved: chosen.saved ?? stageNow(chosen.build),
    // The two are only alike at the same level.
    ...(origin && origin.of !== 'person' && { origin: { ...origin, ...atLevel(origin, level) } })
  }
}

/** Another build at the level of the one it is compared with, also when the AI did not say which. */
function besideAt(chosen: ChosenBuild, from: ChosenBuild, level: number | null): ChosenBuild {
  const at = level ?? from.build.character.level
  const own = chosen.build.character.level
  if (chosen.of === 'person') {
    return own === at
      ? chosen
      : {
          ...chosen,
          notes: [
            ...chosen.notes,
            `Not measured alike: the player is at level ${own} and the other at ${at}. Call again with "level": ${own}.`
          ]
        }
  }
  return level === null && own === at ? chosen : playedAt(chosen, at)
}

/** With the resistances losing the same as those of the build it is compared with. */
export async function alike(
  chosen: ChosenBuild,
  { penalty }: MeasuredBuild,
  measure: (chosen: ChosenBuild) => Promise<MeasuredBuild>
): Promise<ChosenBuild> {
  if (penalty === null || chosen.of === 'person' || (await measure(chosen)).penalty === penalty) {
    return chosen
  }
  const xml = penaltySet(chosen.xml, penalty)
  return {
    ...chosen,
    xml,
    build: parsePob2Xml(xml, chosen.build.source),
    made: [...chosen.made, { kind: 'penalty', value: penalty }]
  }
}

/** Makes one option of the AI, measures it and keeps it as a draft. What the engine would leave out
 *  without a word is refused in words. */
export async function tryOption(
  { choose, names, readTree, measurer, drafts }: OptionParts,
  { option, from, level, before, sessionId }: OptionToTry,
  signal: AbortSignal
): Promise<MeasuredOption> {
  const { name, changes } = option
  const { game, supports, bases } = await names()
  const measure = async (one: ChosenBuild, mainGroup?: number): Promise<MeasuredBuild> =>
    measuredOr(await measurer.measure(one, signal, mainGroup))
  const base = option.build
    ? await alike(
        besideAt(await choose(sessionId, option.build, signal), from, level),
        before,
        measure
      )
    : from
  const sources = { game, supports, bases, readTree }
  const changed = await changeOnward(base, changes, sources, level, signal)
  const saysLevel = changes.some(({ kind }) => kind === 'level')
  const saysPenalty = changes.some(({ kind }) => kind === 'penalty')
  let chosen: ChosenBuild = {
    ...base,
    origin: from.origin ?? (from.of === 'new' ? undefined : from),
    saved:
      base.saved && saysLevel
        ? { ...base.saved, level: changed.build.character.level }
        : base.saved,
    xml: changed.xml,
    build: changed.build,
    made: [...base.made, ...changed.made],
    notes: [...base.notes, ...changed.notes],
    isPenaltyUnknown: base.isPenaltyUnknown === true && !saysPenalty
  }
  const measured = await measuredBeside({ from, before }, chosen, (group) => measure(chosen, group))
  const putOn = new Set<string>()
  const takenOff = new Set<string>()
  for (const { kind, place, in: item } of changed.made) {
    if (kind === 'item' && place) {
      const [into, outOf] = item ? [putOn, takenOff] : [takenOff, putOn]
      into.add(place)
      outOf.delete(place)
    }
  }
  // A jewel is in the tree, not among the pieces the engine lists.
  const missing = [...putOn].filter(
    (place) => !place.startsWith('Jewel ') && !measured.worn.has(place)
  )
  if (missing.length > 0) {
    throw new ToolRefused(
      `The engine did not accept the item in ${missing.join(' and ')}: it does not go there with the other hand as it is, or its base is not known.`
    )
  }
  const [misfit] = measuredOr(
    await measurer.misfits(
      changed,
      supportsToCheck(changed.xml, changed.build, changed.made, supports),
      signal
    )
  )
  if (misfit) {
    const gem = [...supports.values()].find(({ gemId }) => gemId === misfit.gemId)
    throw new ToolRefused(
      `The game does not accept ${gem?.name ?? 'that support'} in that skill. find_names lists other supports.`
    )
  }
  // Another build wears what it wears.
  const emptied = [...(option.build ? [] : before.worn)].filter(
    (place) => !measured.worn.has(place) && !takenOff.has(place)
  )
  if (emptied.length > 0) {
    const xml = itemsTaken(chosen.xml, emptied)
    chosen = {
      ...chosen,
      xml,
      build: parsePob2Xml(xml, chosen.build.source),
      notes: [...chosen.notes, `The item in ${emptied.join(' and ')} had to come off.`]
    }
  }
  return { name, draft: drafts.add(sessionId, chosen).key, chosen, measured }
}

/** Where each new support ended up, by the engine's count of the skills. */
function supportsToCheck(
  xml: string,
  build: Poe2Build,
  made: readonly MadeChange[],
  supports: NameSources['supports']
): readonly SupportToCheck[] {
  const groups =
    build.sets.skills.find(({ id }) => id === build.sets.activeSkillSetId)?.groups ?? []
  return made.flatMap(({ kind, place, in: added }) => {
    const gem = kind === 'support' && added ? supports.get(added.toLowerCase()) : undefined
    const skill = place?.toLowerCase()
    const group = gem
      ? groups.find(
          (one) =>
            one.activeGems.some(({ name }) => name.toLowerCase() === skill) &&
            one.supportGems.some(({ name }) => name === gem.name)
        )
      : undefined
    const engine = group ? engineGroup(xml, group.index) : null
    return gem && group && engine !== null
      ? [
          {
            group: engine,
            index: group.gems.findIndex(({ name }) => name === gem.name) + 1,
            last: group.gems.length,
            gemId: gem.gemId
          }
        ]
      : []
  })
}
