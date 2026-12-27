import {
  savedSelection,
  treeIn,
  type BuildSelection,
  type Poe2Build,
  type Poe2BuildItem,
  type Poe2Gem,
  type Poe2ItemRarity,
  type Poe2SkillGroup
} from '../build'
import { phasesOf, type BuildPhase } from '../build/phases'

export type PathPiece = {
  readonly name: string
  readonly base: string
  readonly rarity: Poe2ItemRarity
}

/** One thing a path has unlike the original. Names are the game's English ones, for the screen to say
 *  in the person's language. */
export type PathChange =
  | {
      readonly kind: 'item'
      /** By the build file's name for the place; `Jewel` for one in the tree. */
      readonly slot: string
      readonly out: PathPiece | null
      readonly in: PathPiece | null
    }
  | { readonly kind: 'skill'; readonly out: string | null; readonly in: string | null }
  | {
      readonly kind: 'support'
      readonly skill: string
      readonly out: readonly string[]
      readonly in: readonly string[]
    }
  | { readonly kind: 'points'; readonly out: number; readonly in: number }
  | { readonly kind: 'ascendancy'; readonly out: string; readonly in: string }

const pieceOf = ({ name, base, rarity }: Poe2BuildItem): PathPiece => ({ name, base, rarity })

const written = (item: Poe2BuildItem | undefined): string =>
  item
    ? JSON.stringify([
        item.rarity === 'UNIQUE' || item.rarity === 'RELIC' ? item.name : '',
        item.base,
        item.rarity,
        item.quality ?? 0,
        item.corrupted,
        item.lines.toSorted()
      ])
    : ''

function itemChanges(
  one: Poe2Build,
  other: Poe2Build,
  [from, to]: readonly [string, string]
): PathChange[] {
  const [was, is] = [[one, from] as const, [other, to] as const].map(([build, id]) =>
    build.sets.items.find((set) => set.id === id)
  )
  return (['slots', 'jewelSockets'] as const).flatMap((list) => {
    const [before, after] = [was?.[list] ?? {}, is?.[list] ?? {}]
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(
      (place): PathChange[] => {
        const [out, into] = [before[place], after[place]]
        return written(out) === written(into)
          ? []
          : [
              {
                kind: 'item',
                slot: list === 'slots' ? place : 'Jewel',
                out: out ? pieceOf(out) : null,
                in: into ? pieceOf(into) : null
              }
            ]
      }
    )
  })
}

type Counted = ReadonlyMap<string, Poe2SkillGroup>

/** By the skill's name; the first group wins when two have the same one. */
function skillsIn({ sets }: Poe2Build, id: string): Counted {
  const found = new Map<string, Poe2SkillGroup>()
  for (const group of sets.skills.find((set) => set.id === id)?.groups ?? []) {
    for (const { name, enabled } of group.activeGems) {
      if (enabled && group.enabled && !found.has(name)) {
        found.set(name, group)
      }
    }
  }
  return found
}

const enabledIn = (gems: readonly Poe2Gem[]): readonly string[] =>
  gems.filter(({ enabled }) => enabled).map(({ name }) => name)

function skillChanges(was: Counted, is: Counted): PathChange[] {
  const out = [...was.keys()].filter((name) => !is.has(name))
  const into = [...is.keys()].filter((name) => !was.has(name))
  const swapped = Array.from(
    { length: Math.max(out.length, into.length) },
    (_, at): PathChange => ({ kind: 'skill', out: out[at] ?? null, in: into[at] ?? null })
  )
  const seen = new Set<Poe2SkillGroup>()
  const supports = [...is].flatMap(([skill, group]): PathChange[] => {
    const before = was.get(skill)
    if (!before || seen.has(group)) {
      return []
    }
    seen.add(group)
    const [had, has] = [enabledIn(before.supportGems), enabledIn(group.supportGems)]
    const gone = had.filter((name) => !has.includes(name))
    const come = has.filter((name) => !had.includes(name))
    return gone.length + come.length > 0 ? [{ kind: 'support', skill, out: gone, in: come }] : []
  })
  return [...swapped, ...supports]
}

function pointsIn(build: Poe2Build, treeIndex: number): ReadonlySet<number> {
  const tree = treeIn(build, treeIndex)
  return new Set(tree ? [...tree.nodes, ...tree.weaponSet1Nodes, ...tree.weaponSet2Nodes] : [])
}

function pointChanges(was: ReadonlySet<number>, is: ReadonlySet<number>): PathChange[] {
  const out = [...was].filter((id) => !is.has(id)).length
  const into = [...is].filter((id) => !was.has(id)).length
  return out + into > 0 ? [{ kind: 'points', out, in: into }] : []
}

/** What is unlike in one stage of two builds, the biggest decisions first. */
export function changesIn(
  one: Poe2Build,
  other: Poe2Build,
  from: BuildSelection,
  to: BuildSelection
): readonly PathChange[] {
  const [out, into] = [one.character.ascendancy, other.character.ascendancy]
  return [
    ...(out === into ? [] : [{ kind: 'ascendancy' as const, out, in: into }]),
    ...skillChanges(skillsIn(one, from.skillSetId), skillsIn(other, to.skillSetId)),
    ...itemChanges(one, other, [from.itemSetId, to.itemSetId]),
    ...pointChanges(pointsIn(one, from.treeIndex), pointsIn(other, to.treeIndex))
  ]
}

export type PathChanges = {
  readonly list: readonly PathChange[]
  /** Other stages of the guide where it is not the same either. */
  readonly moreStages: number
}

const twin = (
  phases: readonly BuildPhase[],
  phase: BuildPhase,
  at: number
): BuildPhase | undefined =>
  phases.find(({ key, title }) => key === phase.key && title === phase.title) ?? phases[at]

/** What a path has unlike the original, at the stage it begins, or at the first one that changes. */
export function pathChanges(
  original: Poe2Build,
  path: Poe2Build,
  since: string | null = null
): PathChanges {
  const [before, after] = [phasesOf(original), phasesOf(path)]
  const stages = before.map((phase, at) => {
    const same = twin(after, phase, at)
    return {
      key: phase.key,
      list: same ? changesIn(original, path, phase.selection, same.selection) : []
    }
  })
  const saved = changesIn(original, path, savedSelection(original), savedSelection(path))
  const changed = stages.filter(({ list }) => list.length > 0)
  const chosen = changed.find(({ key }) => key === since)
  const list = chosen?.list ?? (saved.length > 0 ? saved : (changed[0]?.list ?? []))
  return { list, moreStages: Math.max(0, changed.length - 1) }
}

/** The stages before this one are as the original has them. False when it has no such stage. */
export function keepsEarlier(original: Poe2Build, path: Poe2Build, since: string): boolean {
  const [before, after] = [phasesOf(original), phasesOf(path)]
  const from = before.findIndex(({ key }) => key === since)
  return (
    from !== -1 &&
    before.slice(0, from).every((phase, at) => {
      const same = twin(after, phase, at)
      return (
        same !== undefined &&
        changesIn(original, path, phase.selection, same.selection).every(
          // The ascendancy is one for the whole file.
          ({ kind }) => kind === 'ascendancy'
        )
      )
    })
  )
}
