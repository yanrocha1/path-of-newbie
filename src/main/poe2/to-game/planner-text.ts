import { createHash } from 'node:crypto'
import { treeIn, type Poe2Build } from '../../../shared/poe2/build'
import { savedSelection } from '../../../shared/poe2/build/build-view'
import {
  ABOUT_KEY,
  type ToGameGain,
  type ToGameGem,
  type ToGameLook,
  type ToGamePoint,
  type ToGameWhy
} from '../../../shared/poe2/to-game'
import type { PlannerClass, PlannerGameData } from '../build/planner-game-data'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { attributeNote, plainNote } from '../build/planner-words'
import { sanitizePlainText } from '../build/pob-item-parser'
import type { AcceptedGains } from './accepted-gains'
import { gemsIn, skillsOf } from './planned-gems'
import { itemsIn, PLACE_IDS } from './planned-items'
import { pointsIn } from './planned-points'
import { levelledStages, overlaps, type LevelledStage } from './stage-levels'

const LONGEST_NAME = 80
/** What is left of an emoji cut in the middle. */
const HALF_LETTER = /[\uD800-\uDBFF]$/
const ATTRIBUTE_NAMES = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' } as const

/** Everything of the build the game's file can tell, and how to write it. */
export type PlannedFile = {
  readonly look: Omit<ToGameLook, 'written' | 'hasPlace' | 'offers' | 'mayFollow'>
  /** The file's text, with the words the window gave to its entries. */
  readonly write: (notes: Readonly<Record<string, string>>) => string
}

export function nameOf({ source, character }: Poe2Build): string {
  const written = 'fileName' in source ? source.fileName.replace(/\.(?:xml|build)$/i, '') : ''
  const name = sanitizePlainText(written, 200)
    .replace(/[_\s]+/g, ' ')
    .trim()
  const who = character.ascendancy === 'None' ? character.className : character.ascendancy
  return (name || who || 'Path of Newbie').slice(0, LONGEST_NAME).replace(HALF_LETTER, '').trim()
}

function whoIs(
  { character }: Poe2Build,
  game: PlannerGameData
): { id: string; who: PlannerClass } | null {
  const found = [...game.ascendancies].find(
    ([, who]) => who.ascendancy === character.ascendancy && who.className === character.className
  )
  return found ? { id: found[0], who: found[1] } : null
}

const entry = (
  id: Readonly<Record<string, string | number>>,
  { from, to }: { from: number; to: number },
  text: string
): object => ({ ...id, level_interval: [from, to], ...(text ? { additional_text: text } : {}) })

/** The build as the game's planner writes one: only fields src/main/poe2/build/planner-file.ts reads.
 *  Null when it would be empty. */
export function plannedFile(
  build: Poe2Build,
  game: PlannerGameData,
  accepted: AcceptedGains,
  tree: Poe2CompactTree | null
): PlannedFile | null {
  const { stages, unsaid } = levelledStages(build)
  const isPlanner = build.source.kind === 'planner'
  const notes = build.source.kind === 'planner' ? build.source.plan.notes : []
  const own = whoIs(build, game)
  const who = own?.who ?? null
  const { points, stringIds, left: pointsLeft } = pointsIn(build, stages, who, game, tree)
  const gems = gemsIn(build, stages, game)
  const swapped = (gains: readonly ToGameGain[] | undefined): ToGameWhy =>
    gains ? { from: 'swap', gains } : null
  const { skills, gemIds } = skillsOf(
    stages,
    gems.at,
    (gem, skill, stage) => {
      const isSwapped = skill !== null && stage.selection.skillSetId === build.sets.activeSkillSetId
      const note = notes.find(
        (one) =>
          one.kind === 'gem' &&
          one.about === gem &&
          (one.skill ?? null) === skill &&
          overlaps(one, stage)
      )
      return (
        (isSwapped ? swapped(accepted.gem(gem, skill)) : null) ??
        (note ? { from: 'author', text: note.text } : null)
      )
    },
    !isPlanner,
    build.sets.activeSkillSetId
  )
  const { items, left: itemsLeft } = itemsIn(
    build,
    stages,
    game,
    notes.filter(({ kind }) => kind === 'item'),
    accepted.slots
  )
  if (points.length + skills.length + items.length === 0) {
    return null
  }
  const setAt = ({ selection }: LevelledStage) =>
    build.sets.items.find(({ id }) => id === selection.itemSetId)
  const jewelsAt = (stage: LevelledStage): number =>
    new Set([
      ...Object.keys(setAt(stage)?.jewelSockets ?? {}),
      ...Object.keys(treeIn(build, stage.selection.treeIndex)?.sockets ?? {})
    ]).size
  const isAt =
    (level: number) =>
    ({ from, to }: { from: number; to: number }): boolean =>
      from <= level && level <= to
  const shownPoints = points.map(({ node, from, to, weaponSet, attribute }): ToGamePoint => {
    const note = notes.find(
      (one) => one.kind === 'point' && one.about === String(node) && overlaps(one, { from, to })
    )
    return {
      key: `point:${node}:${weaponSet}@${from}`,
      node,
      from,
      to,
      weaponSet,
      attribute,
      ...(note && { why: { from: 'author', text: note.text } })
    }
  })
  const told = {
    name: nameOf(build),
    stages: stages.map(({ from, to }) => ({
      from,
      to,
      points: new Set(points.filter(isAt(to)).map(({ node }) => node)).size,
      gems: skills.filter(isAt(to)).length,
      items: items.filter(isAt(to)).length
    })),
    isGuessed: tree !== null && !isPlanner && points.length > 0,
    points: shownPoints,
    skills,
    items,
    left: {
      jewels: Math.max(...stages.map(jewelsAt)),
      metaGems: gems.meta,
      supports: gems.alone,
      gemsOff: gems.off,
      gemsUnknown: gems.unknown,
      points: pointsLeft,
      runes: Math.max(...stages.map((stage) => Object.keys(setAt(stage)?.runes ?? {}).length)),
      items: itemsLeft,
      stages: unsaid,
      ascendancy: own === null
    }
  }
  // The reasons stay out: forgetting an old swap changes nothing of the build.
  const id = createHash('sha256')
    .update(
      JSON.stringify([own?.id, told], (key, value: unknown) => (key === 'why' ? null : value))
    )
    .digest('hex')

  const link = build.source.kind === 'link' ? build.source.url : null
  const write: PlannedFile['write'] = (written) => {
    const wordsOf = (key: string): string =>
      Object.hasOwn(written, key) ? plainNote(written[key] ?? '') : ''
    const gem = (one: ToGameGem): object =>
      entry({ id: gemIds.get(one.key) ?? '' }, one, wordsOf(one.key))
    return `${JSON.stringify(
      {
        name: told.name,
        ...(link ? { link } : {}),
        ...(wordsOf(ABOUT_KEY) ? { description: wordsOf(ABOUT_KEY) } : {}),
        ...(own ? { ascendancy: own.id } : {}),
        passives: shownPoints.map((point) => {
          const { node, weaponSet, attribute, key } = point
          const words = wordsOf(key)
          return entry(
            {
              id: stringIds.get(node) ?? '',
              ...(weaponSet === 0 ? {} : { weapon_set: weaponSet })
            },
            point,
            attribute ? attributeNote(attribute, words || ATTRIBUTE_NAMES[attribute]) : words
          )
        }),
        skills: skills.map((skill) => ({
          ...gem(skill),
          ...(skill.supports.length > 0 ? { support_skills: skill.supports.map(gem) } : {})
        })),
        inventory_slots: items.map((item) =>
          entry(
            {
              ...PLACE_IDS.get(item.place),
              ...(item.unique ? { unique_name: item.unique } : {})
            },
            item,
            wordsOf(item.key) ||
              (item.unique ? '' : plainNote([item.base, ...item.lines].filter(Boolean).join('\n')))
          )
        )
      },
      null,
      2
    )}\n`
  }
  const { treeIndex } = savedSelection(build)
  const swapsAt = stages.findLast(({ selection }) => selection.treeIndex === treeIndex)?.to ?? null
  return { look: { id, ...told, pointGains: accepted.points, swapsAt }, write }
}
