import {
  gemKey,
  uniquesIn,
  type PlannerClass,
  type PlannerGameData,
  type PlannerGem,
  type PlannerNode
} from './planner-game-data'

const gem = (name: string, maxLevel = 20): [string, PlannerGem] => {
  const gameId = `Metadata/Items/Gems/${maxLevel === 1 ? 'Support' : 'Skill'}Gem${name}`
  return [gemKey(gameId), { name, gameId, variantId: name, skillId: `${name}Player`, maxLevel }]
}
const who = (className: string, classInternalId: number, ascendancy: string | null = null) =>
  ({ className, classInternalId, ascendancy }) satisfies PlannerClass

/** A tree in a line, 1 to 6, from where a witch and a sorceress begin; 5 gives an attribute. The
 *  warrior's is 11 and 12, and the Lich's own points are 21 and 22, which also opens a way to 6. */
export const GAME: PlannerGameData = {
  nodes: new Map([
    ...[1, 2, 3, 4, 5, 6].map((id): [string, PlannerNode] => [
      `p${id}`,
      {
        id,
        links: [id === 1 ? 100 : id - 1, id === 6 ? 22 : id + 1],
        isAttribute: id === 5,
        ascendancy: null
      }
    ]),
    ['witch', { id: 100, links: [1, 200], isAttribute: false, ascendancy: null }],
    ['w1', { id: 11, links: [101, 12], isAttribute: false, ascendancy: null }],
    ['w2', { id: 12, links: [11], isAttribute: false, ascendancy: null }],
    ['lich', { id: 200, links: [100, 21], isAttribute: false, ascendancy: 'Lich' }],
    ['a1', { id: 21, links: [200, 22], isAttribute: false, ascendancy: 'Lich' }],
    ['a2', { id: 22, links: [21, 6], isAttribute: false, ascendancy: 'Lich' }]
  ]),
  starts: new Map([
    [100, ['Witch', 'Sorceress']],
    [101, ['Warrior']],
    [200, ['Lich']]
  ]),
  ascendancies: new Map([['Witch3', who('Witch', 1, 'Lich')]]),
  classes: new Map([
    ['Witch', who('Witch', 1)],
    ['Sorceress', who('Sorceress', 7)],
    ['Warrior', who('Warrior', 6)]
  ]),
  gems: new Map([gem('Contagion'), gem('Swift Affliction', 1)]),
  uniques: new Map(
    uniquesIn(
      '[[\nAbyssus\nGoliath Greathelm\nVariant: Pre 1.0\nVariant: Current\nImplicits: 0\n{variant:1}{tags:life}+5 to maximum Life\n{variant:2}{tags:life}+(20-30) to maximum Life\n]]'
    ).map((unique) => [unique.name.toLowerCase(), unique])
  )
}

export const [CONTAGION, SWIFT] = [...GAME.gems.values()].map(({ gameId }) => gameId)
