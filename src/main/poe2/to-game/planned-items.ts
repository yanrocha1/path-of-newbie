import type { Poe2Build, Poe2BuildItem, Poe2PlannerNote } from '../../../shared/poe2/build'
import { fileSlot, savedSelection } from '../../../shared/poe2/build/build-view'
import type { ItemSlot } from '../../../shared/poe2/highlight-targets'
import type { ToGameItem } from '../../../shared/poe2/to-game'
import { BELT, PLACES } from '../build/planner-places'
import type { PlannerGameData } from '../build/planner-game-data'
import { overlaps, staysOf, type LevelledStage } from './stage-levels'

export const PLACE_IDS = new Map<string, { inventory_id: string; slot_x?: number }>([
  ...Object.entries(PLACES).map(([id, place]) => [place, { inventory_id: id }] as const),
  ...BELT.map((place, at) => [place, { inventory_id: 'Flask1', slot_x: at }] as const)
])

const identityOf = ({ rarity, name, base, lines }: Poe2BuildItem): string =>
  JSON.stringify([rarity, name, base, lines])

export function itemsIn(
  build: Poe2Build,
  stages: readonly LevelledStage[],
  game: PlannerGameData,
  authorNotes: readonly Poe2PlannerNote[],
  swapped: ReadonlySet<ItemSlot>
): { items: readonly ToGameItem[]; left: number } {
  const sets = stages.map(
    ({ selection }) => build.sets.items.find(({ id }) => id === selection.itemSetId)?.slots ?? {}
  )
  const places = [...new Set(sets.flatMap((slots) => Object.keys(slots)))]
  const told = new Set<Poe2PlannerNote>()
  const saved = savedSelection(build)
  const changed = new Set([...swapped].map((slot) => fileSlot(saved, slot)))
  const noteAt = (place: string, index: number): Poe2PlannerNote | undefined => {
    const { from, to, selection } = stages[index]!
    const note = authorNotes.find((one) => one.about === place && overlaps(one, { from, to }))
    if (note) {
      told.add(note)
    }
    return selection.itemSetId === saved.itemSetId && changed.has(place) ? undefined : note
  }
  const worn = places
    .filter((place) => PLACE_IDS.has(place))
    .flatMap((place) => {
      const byIdentity = new Map(
        sets.flatMap((slots) => {
          const item = slots[place]
          return item ? [[identityOf(item), item] as const] : []
        })
      )
      return [...byIdentity].flatMap(([identity, item]) =>
        staysOf(stages, (index) => {
          const here = sets[index]?.[place]
          return (
            here !== undefined &&
            identityOf(here) === identity &&
            (noteAt(place, index)?.text ?? true)
          )
        }).map(({ from, to, first }): ToGameItem => {
          const isUnique = item.rarity === 'UNIQUE' || item.rarity === 'RELIC'
          const unique = isUnique ? game.uniques.get(item.name.toLowerCase())?.name : undefined
          const note = noteAt(place, first)
          return {
            key: `item:${place}@${from}`,
            place,
            from,
            to,
            unique: unique ?? null,
            base: isUnique ? `${item.name}, ${item.base}` : item.base,
            rarity: item.rarity,
            lines: item.lines,
            why: note ? { from: 'author', text: note.text } : null
          }
        })
      )
    })
  const onlyTold = authorNotes
    .filter((note) => PLACE_IDS.has(note.about) && !told.has(note))
    .map(({ about, from, to, text }, at): ToGameItem => ({
      key: `note:${at}`,
      place: about,
      from,
      to,
      unique: null,
      base: '',
      rarity: 'UNKNOWN',
      lines: [],
      why: { from: 'author', text }
    }))
  return {
    items: [...worn, ...onlyTold],
    left: places.filter((place) => !PLACE_IDS.has(place)).length
  }
}
