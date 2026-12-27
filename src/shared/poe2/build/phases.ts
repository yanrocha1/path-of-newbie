import type { Poe2PhaseSelection } from '../engine'
import type { Poe2Build } from './build-types'
import { CAMPAIGN } from '../leveling/campaign-table'
import { mainGroupOf, otherMainPlace } from './main-gem'
import { savedSelection, withItemSet, type BuildSelection } from './build-view'

export type BuildPhase = {
  key: string
  /** The level the file's own title gives, or where the act it names begins. Else null. */
  level: number | null
  /** The title gives the act and not the level: the title is its name. */
  byAct?: true
  /** The last level of the stage, in a file that says where each one ends. */
  until: number | null
  /** Where the title itself says the stage ends, in any file. */
  lastLevel: number | null
  final: boolean
  /** More than one title calls itself the last: that word alone does not tell them apart. */
  oneOfEnds?: true
  /** The file's title, for when it gives no level. */
  title: string
  /** The same title when the person takes spoilers. The sets are matched by `title`. */
  shownTitle?: string
  selection: BuildSelection
  configSetId: string
}

type Titled = { readonly id: string; readonly title: string }
type Moment = { from: number | null; to: number | null; final: boolean; byAct?: true }

const LEVELS = /\b(?:n[ií]vel|nv|level|lvl|lv)\.?\s*(\d{1,3})(?:\s*(?:-|–|a|to)\s*(\d{1,3}))?/i
const ACT = /\b(?:acts?|atos?)\s*([1-6])\b/i
const FINAL = /\b(?:end\s?game|final|late\s?game)\b/i

function momentOf(title: string): Moment {
  const found = LEVELS.exec(title)
  const from = found ? Number(found[1]) : null
  const final = FINAL.test(title)
  const act = found || final ? undefined : ACT.exec(title)?.[1]
  const begins = CAMPAIGN.acts.find(({ id }) => id === Number(act))?.from
  return begins === undefined
    ? { from, to: found?.[2] ? Number(found[2]) : from, final }
    : { from: begins, to: begins, final, byAct: true }
}

/** The stages that call themselves the last. A guide may have several, each with its own things. */
const endsOf = (list: readonly Titled[]): readonly Titled[] =>
  list.filter(({ title }) => momentOf(title).final)

const plain = (title: string): string => title.trim().toLowerCase()

/** The set of another list that goes with a phase of the main one: the same title, then the same
 *  stretch of levels, then the same place in a list just as long. Null when the file does not say. */
function matching(sets: readonly Titled[], phase: Titled, main: readonly Titled[]): string | null {
  const same = sets.find((set) => plain(set.title) === plain(phase.title))
  if (same) {
    return same.id
  }
  const { from, final } = momentOf(phase.title)
  const moments = sets.map((set) => ({ id: set.id, ...momentOf(set.title) }))
  if (final) {
    const [mine, theirs] = [endsOf(main), endsOf(sets)]
    const begins = moments.find((set) => set.final && from !== null && set.from === from)
    const beside =
      mine.length === theirs.length ? theirs[mine.findIndex(({ id }) => id === phase.id)] : null
    const own = begins ?? beside ?? theirs[0]
    if (own) {
      return own.id
    }
  } else if (from !== null) {
    const inside = moments.find(
      (set) => !set.final && set.from !== null && set.from <= from && from <= (set.to ?? set.from)
    )
    if (inside) {
      return inside.id
    }
  }
  // An act says less than a level: of titles that do not match, the place in the list still tells.
  const saysNothing = moments.every((set) => (set.from === null || set.byAct) && !set.final)
  const place = main.findIndex(({ id }) => id === phase.id)
  return saysNothing && sets.length === main.length ? (sets[place]?.id ?? null) : null
}

/** Every stage the file brings, in the order they are played. The trees tell them apart, else the
 *  gems, else the items. A single one is no choice, so there are none. */
export function phasesOf(build: Poe2Build): readonly BuildPhase[] {
  const saved = savedSelection(build)
  // The titles of these are ours, and what they hold is what the file has at their end.
  const saysEnd = build.source.kind === 'planner'
  const trees = build.sets.trees.map((tree) => ({ id: String(tree.index), title: tree.title }))
  const lists = { tree: trees, skill: build.sets.skills, item: build.sets.items }
  const kind = (['tree', 'skill', 'item'] as const).find((name) => lists[name].length > 1)
  if (!kind) {
    return []
  }
  const main: readonly Titled[] = lists[kind]
  const idIn = (list: readonly Titled[], phase: Titled, own: boolean, none: string): string =>
    own ? phase.id : (matching(list, phase, main) ?? none)
  const hasEnds = endsOf(main).length > 1
  const phases = main.map((phase): BuildPhase => {
    const { from, to, final, byAct } = momentOf(phase.title)
    const itemSetId = idIn(lists.item, phase, kind === 'item', saved.itemSetId)
    const skillSetId = idIn(lists.skill, phase, kind === 'skill', saved.skillSetId)
    return {
      key: phase.id,
      level: from,
      ...(byAct && { byAct }),
      until: saysEnd ? to : null,
      lastLevel: to !== from ? to : null,
      final,
      ...(final && hasEnds && { oneOfEnds: true }),
      title: phase.title,
      selection: withItemSet(
        build,
        {
          ...saved,
          skillSetId,
          treeIndex: Number(idIn(trees, phase, kind === 'tree', String(saved.treeIndex)))
        },
        itemSetId
      ),
      configSetId: idIn(build.sets.configs, phase, false, build.sets.activeConfigSetId)
    }
  })
  const highest = Math.max(0, ...phases.map(({ level, final }) => (final ? 0 : (level ?? 0))))
  return phases.toSorted(
    (a, b) => order(a, highest) - order(b, highest) || (a.level ?? 1000) - (b.level ?? 1000)
  )
}

/** The gems the file itself gives a stage. Null when it does not say: the stage then only borrows
 *  those the file was saved with. */
export function saidSkillSet({ sets }: Poe2Build, { key, title }: BuildPhase): string | null {
  const { trees, skills } = sets
  if (skills.length < 2) {
    return skills[0]?.id ?? null
  }
  if (trees.length < 2) {
    return key
  }
  return matching(skills, { id: key, title }, LISTS.tree(sets))
}

const LISTS = {
  tree: ({ trees }: Poe2Build['sets']): readonly Titled[] =>
    trees.map(({ index, title }) => ({ id: String(index), title })),
  skill: ({ skills }: Poe2Build['sets']): readonly Titled[] => skills,
  item: ({ items }: Poe2Build['sets']): readonly Titled[] => items
}

/** The set the file itself gives a stage, by its id. Null when it does not say, also when one alone
 *  stands for every stage: nobody plays the first levels with what the last one has. */
export function ownSetOf(
  { sets }: Poe2Build,
  { key, title }: BuildPhase,
  part: keyof typeof LISTS
): string | null {
  const own = LISTS[part](sets)
  const kinds = ['tree', 'skill', 'item'] as const
  const kind = kinds.find((name) => LISTS[name](sets).length > 1)
  if (!kind || own.length < 2) {
    return null
  }
  const main = LISTS[kind](sets)
  return kind === part ? key : matching(own, { id: key, title }, main)
}

/** Without a level the file's order stays, before the last stage. One called the last that begins before
 *  another stage is not. */
function order({ final, level }: BuildPhase, highest: number): number {
  return final && (level === null || level >= highest) ? 1000 : (level ?? 500)
}

/** The stage somebody of this level plays. Null when the file gives no levels to its stages. */
export function phaseAtLevel(phases: readonly BuildPhase[], level: number): BuildPhase | null {
  const timed = phases.filter((phase) => phase.level !== null)
  return timed.findLast((phase) => (phase.level ?? 0) <= level) ?? timed[0] ?? null
}

/** The phase on the screen: the one whose sets are all chosen, else the one with its tree. */
export function phaseShown(
  phases: readonly BuildPhase[],
  selection: BuildSelection
): BuildPhase | null {
  const parts = ['treeIndex', 'skillSetId', 'itemSetId'] as const
  const exact = phases.find((phase) =>
    parts.every((part) => phase.selection[part] === selection[part])
  )
  const byTree = phases.filter((phase) => phase.selection.treeIndex === selection.treeIndex)
  return exact ?? (byTree.length === 1 ? (byTree[0] ?? null) : null)
}

/** What the engine is asked for, to have a stage of the build. */
export function engineSelection(build: Poe2Build, selection: BuildSelection): Poe2PhaseSelection {
  const phase = phaseShown(phasesOf(build), selection)
  const { character, sets } = build
  // The engine keeps the one of the stage before when none is said.
  const main =
    selection.skillSetId === sets.activeSkillSetId
      ? (otherMainPlace(build) ?? character.mainSocketGroup)
      : mainGroupOf(build, selection.skillSetId)?.index
  const isSaved = selection.treeIndex === sets.activeTreeIndex
  return {
    spec: selection.treeIndex,
    itemSet: Number(selection.itemSetId),
    skillSet: Number(selection.skillSetId),
    configSet: Number(
      isSaved ? sets.activeConfigSetId : (phase?.configSetId ?? sets.activeConfigSetId)
    ),
    level: isSaved ? character.level : (phase?.until ?? phase?.level ?? character.level),
    ...(main !== undefined && { mainSocketGroup: main })
  }
}

/** The stage that lends the person what the app does not know of them: the one of their level, or the
 *  one the file was saved with when its stages give no levels. */
export function selectionAtLevel(build: Poe2Build, level: number | null): BuildSelection {
  const phase = level === null ? null : phaseAtLevel(phasesOf(build), level)
  return phase?.selection ?? savedSelection(build)
}
