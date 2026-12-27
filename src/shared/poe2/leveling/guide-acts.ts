import type { Poe2Build } from '../build'
import { officialBase, officialGem, officialUnique } from '../build/game-names'
import { ownSetOf, phasesOf, type BuildPhase } from '../build/phases'
import { fileSlot, treeIn } from '../build/build-view'
import { reachOfSource } from '../build/build-parts'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import { askedAt, FAMILY, type AskedAt, type GemLevels } from '../live/level-news'
import { pointsOf } from '../live/way-ahead'
import { hasSets } from '../live/weapon-sets'
import { actOf, LAST_LEVEL, span } from './act-levels'
import { CAMPAIGN, REWARD_NODES } from './campaign-table'
import { guidePoints, type TreeStage } from './guide-points'
import { ENDGAME_ACT, LEVELING_ACTS, type LevelingActId, type LevelingText } from './leveling-types'
import { lookForOf } from './look-for'

export type ActGem = {
  readonly gem: string
  /** Null for one in use since before this act. */
  readonly level: number | null
  readonly instead: string | null
  readonly why: LevelingText | null
  /** Percent of damage the change gave in the engine; missing when nobody measured it. */
  readonly damage?: number
}
export type ActSkill = ActGem & { readonly supports: readonly ActGem[] }
export type ActPiece = {
  readonly slot: ItemSlot
  readonly unique: string | null
  readonly base: string | null
  readonly lookFor: readonly LevelingText[]
  readonly level: number | null
  readonly why: LevelingText | null
  /** The name of what leaves the build from its very place; null when that is not sure, and missing in
   *  what no guide told. */
  readonly leaves?: string | null
}
export type ActPoints = {
  readonly key: string
  readonly take: number
  readonly back: number
  readonly level: number | null
  readonly why: LevelingText | null
  /** When the tree changes for another: the points that go out, and those that come in. */
  readonly turn?: { readonly gone: readonly number[]; readonly came: readonly number[] }
}
/** What the build asks in an act. Null is what nobody said. */
export type BuildAct = {
  /** In use at the end of it, the main one first. */
  readonly skills: readonly ActSkill[] | null
  readonly pieces: readonly ActPiece[] | null
  readonly points: readonly ActPoints[] | null
}
export type BuildActs = Readonly<Record<LevelingActId, BuildAct>>

export type GameOfGuide = {
  readonly gems: GemLevels
  readonly baseLevel: (base: string) => number | null
  /** One nobody spends a point of the levels on: a class's beginning or an ascendancy's. */
  readonly isFree: (point: number) => boolean
}

const NOTHING: BuildAct = { skills: null, pieces: null, points: null }
const ENDGAME_LEVEL = CAMPAIGN.acts.at(-1)?.from ?? 65
const FLASKS: readonly ItemSlot[] = ['lifeFlask', 'manaFlask']

type Stage = BuildPhase & { readonly level: number }

/** The stages with a place in the levels: said by the file, by the act in the title, or by being the
 *  last one. Any other cannot be tied to an act. */
function stagesOf(build: Poe2Build): readonly Stage[] {
  const all = phasesOf(build)
  const timed = all.flatMap((phase): Stage[] =>
    phase.level === null ? [] : [{ ...phase, level: phase.level }]
  )
  const last = all.find((phase) => phase.final && phase.level === null)
  const highest = Math.max(ENDGAME_LEVEL, ...timed.map(({ level }) => level))
  return [
    ...timed.toSorted((a, b) => a.level - b.level),
    ...(last ? [{ ...last, level: Math.min(highest, LAST_LEVEL) }] : [])
  ]
}

function skillsIn(
  act: LevelingActId,
  first: number,
  last: number,
  at: (level: number) => AskedAt
): readonly ActSkill[] | null {
  const { from, end } = span(act)
  if (first > end || from > last) {
    return null
  }
  const begin = Math.max(from, first)
  const stop = Math.min(end, last)
  const seen = new Map<string, ActGem>()
  let before: AskedAt['skills'] = begin > first ? at(begin - 1).skills : new Map()
  for (let level = begin; level <= stop; level += 1) {
    const now = at(level).skills
    for (const [skill, { supports }] of now) {
      const had = before.get(skill)
      if (!had && !seen.has(skill)) {
        seen.set(skill, { gem: skill, level, instead: null, why: null })
      }
      const left = [...(had?.supports ?? [])].filter((one) => !supports.has(one))
      for (const gem of supports) {
        const key = `${skill}\n${gem}`
        if (!had?.supports.has(gem) && !seen.has(key)) {
          const instead = left.find((one) => FAMILY.get(gem)?.includes(one)) ?? null
          seen.set(key, { gem, level, instead, why: null })
        }
      }
    }
    before = now
  }
  const gemOf = (key: string, gem: string): ActGem =>
    seen.get(key) ?? { gem, level: null, instead: null, why: null }
  // Only names of the game's own list go on: the file may have any words in their place.
  return [...before]
    .filter(([skill]) => officialGem(skill) !== null)
    .map(([skill, { supports }]) => ({
      ...gemOf(skill, skill),
      supports: [...supports]
        .filter((gem) => officialGem(gem) !== null)
        .map((gem) => gemOf(`${skill}\n${gem}`, gem))
    }))
}

/** What a planner's author only described: its own words tell one from another and go no further. */
function describedIn(
  { source }: Poe2Build,
  { selection, level, until }: Worn,
  slot: ItemSlot
): readonly Piece[] {
  const place = fileSlot(selection, slot)
  const said =
    source.kind === 'planner'
      ? source.plan.notes.findLast(
          ({ kind, about, from, to }) =>
            kind === 'item' && about === place && from <= (until ?? LAST_LEVEL) && to >= level
        )
      : undefined
  return said
    ? [
        {
          slot,
          unique: null,
          base: null,
          lookFor: lookForOf(said.text.split('\n')),
          level: Math.min(Math.max(level, said.from), LAST_LEVEL),
          why: null,
          words: said.text
        }
      ]
    : []
}

/** `words`: of the author, only to tell two pieces apart. `had`: the names its place had before it. */
type Piece = ActPiece & { readonly words?: string; readonly had?: readonly (string | null)[] }
type Worn = Pick<Stage, 'selection' | 'level' | 'until'>

function piecesOf(
  build: Poe2Build,
  stage: Worn,
  baseLevel: GameOfGuide['baseLevel']
): readonly Piece[] {
  const { selection } = stage
  const slots = build.sets.items.find(({ id }) => id === selection.itemSetId)?.slots ?? {}
  return ITEM_SLOTS.filter((slot) => !FLASKS.includes(slot)).flatMap((slot): Piece[] => {
    const item = slots[fileSlot(selection, slot)]
    if (!item) {
      return [...describedIn(build, stage, slot)]
    }
    // One the game does not have still fills its place, without the name somebody wrote.
    const unique = item.rarity === 'UNIQUE' ? officialUnique(item.name) : null
    const base = officialBase(item.base)
    const asked = Math.max(item.levelReq ?? 0, (base === null ? null : baseLevel(base)) ?? 0)
    const level = Math.min(Math.max(stage.level, asked), LAST_LEVEL)
    const lookFor = unique ? [] : lookForOf(item.lines)
    return [{ slot, unique, base, lookFor, level, why: null }]
  })
}

const sameSlot = (slot: ItemSlot): string => slot.replace(/\d$/, '')
const sameName = (a: Piece, b: Piece): boolean =>
  sameSlot(a.slot) === sameSlot(b.slot) &&
  a.unique === b.unique &&
  a.base === b.base &&
  a.words === b.words

const levelOf = ({ level }: Piece): number => level ?? 1
const withoutWords = ({ slot, unique, base, lookFor, level, why, leaves }: Piece): ActPiece => ({
  slot,
  unique,
  base,
  lookFor,
  level,
  why,
  ...(leaves !== undefined && { leaves })
})
const nameOf = ({ unique, base }: Piece): string | null => unique ?? base

/** By its place in the file, both sets of weapons: the one not in use stays with the person too. */
const everyPlace = (
  build: Poe2Build,
  stage: Worn,
  baseLevel: GameOfGuide['baseLevel']
): ReadonlyMap<string, string | null> =>
  new Map(
    ([1, 2] as const).flatMap((weaponSet) => {
      const selection = { ...stage.selection, weaponSet }
      return piecesOf(build, { ...stage, selection }, baseLevel).map(
        (piece) => [fileSlot(selection, piece.slot), nameOf(piece)] as const
      )
    })
  )

/** What the plan had in its place, unless the stage that brings it still has that one anywhere. */
function leavesFor(piece: Piece, asked: readonly Piece[]): string | null {
  const inPlan = (name: string | null): boolean =>
    name === null ||
    asked.some((one) => sameSlot(one.slot) === sameSlot(piece.slot) && nameOf(one) === name)
  return piece.had?.findLast(inPlan) ?? null
}

/** What the guide itself says, act by act: from its stages and the levels the game asks. A guide with
 *  only its last stage says nothing of the campaign. */
export function guideActs(build: Poe2Build, game: GameOfGuide): BuildActs {
  const stages = stagesOf(build)
  const acts = Object.fromEntries(LEVELING_ACTS.map((act) => [act, { ...NOTHING }])) as Record<
    LevelingActId,
    { -readonly [Part in keyof BuildAct]: BuildAct[Part] }
  >
  const ends = reachOfSource(build.source)?.level ?? LAST_LEVEL
  if (stages.length === 0) {
    const whole = askedAt(build, LAST_LEVEL, game.gems, [])
    const { activeItemSetId } = build.sets
    const weaponSet = build.sets.items.find(({ id }) => id === activeItemSetId)?.weaponSet
    const selection = {
      itemSetId: activeItemSetId,
      weaponSet: weaponSet === 2 ? (2 as const) : (1 as const),
      skillSetId: build.sets.activeSkillSetId,
      treeIndex: build.sets.activeTreeIndex
    }
    acts[ENDGAME_ACT] = {
      skills: skillsIn(ENDGAME_ACT, ENDGAME_LEVEL - 1, LAST_LEVEL, () => whole),
      pieces: piecesOf(build, { selection, level: ENDGAME_LEVEL, until: null }, game.baseLevel).map(
        withoutWords
      ),
      points: null
    }
    return acts
  }

  const isPlanner = build.source.kind === 'planner'
  const having = (part: 'tree' | 'skill' | 'item'): readonly Stage[] =>
    stages.filter((stage) => isPlanner || ownSetOf(build, stage, part) !== null)
  // A set nobody filled says nothing.
  const wearing = (some: readonly Stage[]): readonly Stage[] =>
    some.filter((stage) => piecesOf(build, stage, game.baseLevel).length > 0)
  const [bySkill, byItem, byTree] = [having('skill'), wearing(having('item')), having('tree')]

  const [firstSkill] = bySkill
  const known = new Map<number, AskedAt>()
  const at = (level: number): AskedAt => {
    const found = known.get(level) ?? askedAt(build, level, game.gems, stages)
    known.set(level, found)
    return found
  }
  for (const act of LEVELING_ACTS) {
    const says = (some: readonly Stage[]): boolean =>
      some[0] !== undefined && some[0].level <= span(act).end && span(act).from <= ends
    acts[act].skills = firstSkill ? skillsIn(act, firstSkill.level, ends, at) : null
    acts[act].pieces = says(byItem) ? [] : null
    acts[act].points = says(byTree) ? [] : null
  }

  let worn: readonly Piece[] = []
  let asked: readonly Piece[] = []
  const had = new Map<string, readonly (string | null)[]>()
  for (const stage of byItem) {
    const now = piecesOf(build, stage, game.baseLevel)
    const places = everyPlace(build, stage, game.baseLevel)
    const stay = new Set(places.values())
    const came = now
      .filter((piece) => !worn.some((other) => sameName(piece, other)))
      .map((piece): Piece => {
        const before = had.get(fileSlot(stage.selection, piece.slot)) ?? []
        return { ...piece, had: before.map((name) => (stay.has(name) ? null : name)) }
      })
    // An empty place begins again: what it had left before.
    const kept = [...places].map(
      ([place, name]) => [place, [...(had.get(place) ?? []), name]] as const
    )
    had.clear()
    kept.forEach(([place, names]) => had.set(place, names))
    // The later stage has the last word on a place in its act, and over what nobody could wear yet.
    const isReplaced = (old: Piece): boolean =>
      came.some(
        (one) =>
          one.slot === old.slot &&
          (levelOf(old) >= levelOf(one) || actOf(levelOf(old)) === actOf(levelOf(one)))
      )
    asked = [...asked.filter((old) => !isReplaced(old)), ...came]
    worn = now
  }
  for (const piece of asked) {
    const act = actOf(levelOf(piece))
    const told = withoutWords({ ...piece, leaves: leavesFor(piece, asked) })
    acts[act].pieces = [...(acts[act].pieces ?? []), told]
  }

  const spent = (ids: Iterable<number>): readonly number[] =>
    [...ids].filter((id) => !game.isFree(id) && !REWARD_NODES.has(id))
  const trees = byTree.map(({ key, level, selection }): TreeStage => {
    const tree = treeIn(build, selection.treeIndex)
    const ofSet = (ids: readonly number[] = []): ReadonlySet<number> => new Set(spent(ids))
    return {
      key,
      level,
      has: new Set(spent(tree ? pointsOf(tree) : [])),
      ...(hasSets(tree ?? null) && {
        ofOne: ofSet(tree?.weaponSet1Nodes),
        ofTwo: ofSet(tree?.weaponSet2Nodes)
      })
    }
  })
  for (const { act, points } of guidePoints(trees)) {
    acts[act].points = [...(acts[act].points ?? []), points]
  }
  return acts
}
