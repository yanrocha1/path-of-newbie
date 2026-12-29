import { treeIn, type Poe2Build, type Poe2TreeVersion } from '../../../shared/poe2/build'
import { treeFor, type Poe2CompactTree } from '../../../shared/poe2/tree'
import { parsePob2Xml } from '../build/pob-parser'
import { active, one, swappedXml } from '../swap/swap-xml'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  endOf,
  setAttribute,
  xmlPlaces
} from '../swap/xml-places'
import type { MadeChange } from './drafts'
import type { ItemBases } from './item-bases'
import { itemPut, itemsTaken, placeNamed } from './item-changes'
import type { BuildChange } from './read-changes'
import {
  gemLevelEdits,
  mainSkillEdits,
  skillEdits,
  supportEdit,
  type SkillSources
} from './skill-changes'
import { ascendancySet } from './ascendancy-change'
import { pointEdit, pointsNote } from './tree-changes'

export type ChangeSources = SkillSources & {
  readonly bases: ItemBases
  readonly readTree: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
}

/** A build's text with some changes in it. */
export type ChangedBuild = {
  readonly xml: string
  readonly build: Poe2Build
  readonly made: readonly MadeChange[]
  /** What the AI has to know of how they were made. */
  readonly notes: readonly string[]
}

type Made = Pick<ChangedBuild, 'xml' | 'notes'> & { readonly made: Omit<MadeChange, 'kind'> }

const levelSet = (xml: string, level: number): string => {
  const place = one(xmlPlaces(xml), 'Build')
  return place
    ? applyEdits(xml, [
        setAttribute(xml, place, 'level', String(level)),
        setAttribute(xml, place, 'characterLevelAutoMode', 'false')
      ])
    : xml
}

/** `penalty` is what the resistances lose; Path of Building writes it below zero. */
export function penaltySet(xml: string, penalty: number): string {
  const root = xmlPlaces(xml)
  const input = `<Input name="resistancePenalty" number="${-penalty}"/>`
  const config = one(root, 'Config')
  if (!config) {
    const whole = `<Config activeConfigSet="1"><ConfigSet id="1" title="Default">${input}</ConfigSet></Config>`
    return applyEdits(xml, [appendChild(xml, root, whole)])
  }
  const set = active(xml, config, 'ConfigSet', 'activeConfigSet') ?? config
  const old = childrenOf(set, 'Input').find(
    (place) => attributeOf(xml, place, 'name') === 'resistancePenalty'
  )
  return applyEdits(xml, [
    old ? { from: old.start, to: endOf(old), text: input } : appendChild(xml, set, input)
  ])
}

/** The tree of the build, with the points of its ascendancy as the game names them. */
export async function ownTree(
  build: Poe2Build,
  readTree: ChangeSources['readTree'],
  ascendancy = build.character.ascendancy
): Promise<Poe2CompactTree | null> {
  const version = treeIn(build, build.sets.activeTreeIndex)?.treeVersion
  const tree = version ? await readTree(version) : null
  return tree && treeFor(tree, ascendancy)
}

async function makeOne(
  xml: string,
  build: Poe2Build,
  change: BuildChange,
  sources: ChangeSources
): Promise<Made> {
  switch (change.kind) {
    case 'item': {
      const place = placeNamed(build, change.slot)
      if (!change.text) {
        return { xml: itemsTaken(xml, [place]), notes: [], made: { place } }
      }
      const put = await itemPut(xml, build, place, change.text, sources.bases)
      return { xml: put.xml, notes: [], made: { place, in: put.item.name || put.item.base } }
    }
    case 'support': {
      const { skill, add, remove } = change
      return {
        xml: swappedXml(xml, supportEdit(xml, build, sources, change), null),
        notes: [],
        made: { place: skill, ...(remove && { out: remove }), ...(add && { in: add }) }
      }
    }
    case 'skill': {
      const { add, remove } = change
      return {
        ...skillEdits(xml, build, sources, change),
        made: { ...(remove && { out: remove }), ...(add && { in: add }) }
      }
    }
    case 'main_skill':
      return {
        xml: mainSkillEdits(xml, build, change.skill),
        notes: [],
        made: { in: change.skill }
      }
    case 'gem_level':
      return {
        xml: gemLevelEdits(xml, build, sources, change),
        notes: [],
        made: { place: change.skill, value: change.value }
      }
    case 'point': {
      const { add, remove } = change
      const tree = await ownTree(build, sources.readTree)
      const { edit, notes } = pointEdit(build, tree, change)
      return {
        xml: swappedXml(xml, edit, null),
        notes,
        made: { ...(remove && { out: remove }), ...(add && { in: add }) }
      }
    }
    case 'ascendancy': {
      const tree = await ownTree(build, sources.readTree, change.add)
      const set = ascendancySet(xml, build, tree, sources.game, change.add)
      return {
        xml: set.xml,
        notes: set.notes,
        made: { out: build.character.ascendancy, in: set.ascendancy }
      }
    }
    case 'level':
      return { xml: levelSet(xml, change.value), notes: [], made: { value: change.value } }
    case 'penalty':
      return { xml: penaltySet(xml, change.value), notes: [], made: { value: change.value } }
  }
}

/** Every change is written in the build's own text, one after the other. The engine then reads that
 *  text whole, so what is measured is what would be kept. */
export async function applyChanges(
  { xml, build }: Pick<ChangedBuild, 'xml' | 'build'>,
  changes: readonly BuildChange[],
  sources: ChangeSources,
  signal: AbortSignal
): Promise<ChangedBuild> {
  let now = { xml, build }
  const made: MadeChange[] = []
  const notes: string[] = []
  for (const change of changes) {
    // Each one reads a whole build again: the app answers the person in between.
    await new Promise((go) => setImmediate(go))
    signal.throwIfAborted()
    const done = await makeOne(now.xml, now.build, change, sources)
    made.push({ kind: change.kind, ...done.made })
    notes.push(...done.notes)
    now = { xml: done.xml, build: parsePob2Xml(done.xml, build.source) }
  }
  if (changes.some(({ kind }) => kind === 'point' || kind === 'level')) {
    const note = pointsNote(now.build, await ownTree(now.build, sources.readTree))
    notes.push(...(note ? [note] : []))
  }
  return { ...now, made, notes }
}
