import {
  attributesAt,
  type Poe2Build,
  type Poe2PlannerNote,
  type PointAttribute
} from '../../../shared/poe2/build'
import { BELT, PLACES } from './planner-places'
import type { PlannerGameData } from './planner-game-data'
import { attributeNote } from './planner-words'

type Levels = readonly [number, number]
type Entry = { id: string; level_interval: Levels; additional_text?: string }

const STAGE = /^Level (\d+)-(\d+)$/

/** The file of the game's planner that a build kept by an older version came from, which did not keep
 *  the file itself. Null when the build does not have enough to tell. */
export function plannerTextOf(build: Poe2Build, game: PlannerGameData): string | null {
  const { source, sets, character } = build
  if (source.kind !== 'planner' || !source.plan.gems) {
    return null
  }
  const { plan } = source
  const noteOf = (
    kind: Poe2PlannerNote['kind'],
    about: string,
    [from, to]: Levels,
    skill?: string
  ): string =>
    plan.notes.find(
      (note) =>
        note.kind === kind &&
        note.about === about &&
        note.skill === skill &&
        note.from <= from &&
        note.to >= to
    )?.text ?? ''

  const nodeIds = new Map([...game.nodes].map(([id, node]) => [node.id, id]))
  /** Each phase may have another, so it is that of the last stage in which the point is there. */
  const attributeIn = (node: number, [from, to]: Levels): PointAttribute | null => {
    const inside = sets.trees.filter(({ title }) => {
      const [, first, last] = STAGE.exec(title) ?? []
      return !first || (Number(first) <= to && Number(last) >= from)
    })
    return attributesAt(inside, inside.length).get(node) ?? null
  }
  const passives = plan.points.flatMap(({ node, from, to, weaponSet }) => {
    const id = nodeIds.get(node)
    const words = noteOf('point', String(node), [from, to])
    const attribute = attributeIn(node, [from, to])
    return id
      ? [
          {
            id,
            level_interval: [from, to],
            ...(weaponSet > 0 && { weapon_set: weaponSet }),
            additional_text: attribute ? attributeNote(attribute, words) : words
          }
        ]
      : []
  })

  const gemIds = new Map([...game.gems.values()].map(({ name, gameId }) => [name, gameId]))
  const skills: (Entry & { support_skills: Entry[] })[] = []
  for (const { name, skill, from, to } of plan.gems ?? []) {
    const id = gemIds.get(name)
    if (!id) {
      continue
    }
    const entry: Entry = {
      id,
      level_interval: [from, to],
      additional_text: noteOf('gem', name, [from, to], skill)
    }
    if (skill === undefined) {
      skills.push({ ...entry, support_skills: [] })
    } else {
      // The plan has each skill with its supports right after it.
      skills.at(-1)?.support_skills.push(entry)
    }
  }

  const placeIn = (slot: string): object | null => {
    const id = Object.keys(PLACES).find((one) => PLACES[one] === slot)
    const inBelt = BELT.indexOf(slot)
    return id
      ? { inventory_id: id }
      : inBelt !== -1
        ? { inventory_id: 'Flask1', slot_x: inBelt }
        : null
  }
  const uniques = sets.items.flatMap(({ title, slots }) => {
    const [, from, to] = STAGE.exec(title) ?? []
    return Object.entries(slots).flatMap(([slot, { name, rarity }]) => {
      const place = placeIn(slot)
      return place && from && to && rarity === 'UNIQUE'
        ? [{ ...place, level_interval: [Number(from), Number(to)], unique_name: name }]
        : []
    })
  })
  const told = plan.notes.flatMap(({ kind, about, from, to, text }) => {
    const place = kind === 'item' ? placeIn(about) : null
    return place ? [{ ...place, level_interval: [from, to], additional_text: text }] : []
  })
  const who = [...game.ascendancies, ...game.classes].find(
    ([, { className, ascendancy }]) =>
      className === character.className &&
      (ascendancy ?? 'None') === (character.ascendancy || 'None')
  )
  return JSON.stringify({
    name: source.fileName.replace(/\.build$/i, ''),
    ...(who && { ascendancy: who[0] }),
    passives,
    skills,
    inventory_slots: [...uniques, ...told]
  })
}
