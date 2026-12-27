import type { PlannerGameData } from './planner-game-data'

const SKILLS = [
  'Essence Drain',
  'Contagion',
  'Despair',
  'Withering Presence',
  'Convalescence',
  'Spark',
  'Frostbolt',
  'Ice Nova',
  'Comet',
  'Frost Wall',
  'Orb of Storms',
  'Lightning Warp',
  'Mana Tempest',
  'Elemental Weakness',
  'Flame Wall',
  'Ball Lightning',
  'Enfeeble',
  'Temporal Chains',
  'Vulnerability',
  'Grim Feast',
  'Raise Zombie',
  'Bone Cage',
  'Bonestorm',
  'Unearth',
  'Detonate Dead',
  'Arc',
  'Fireball',
  'Firestorm'
] as const
/** With numerals, in higher versions, of one level only, and of a name the game gave them later. */
const SUPPORTS = [
  'Rapid Casting I',
  'Rapid Casting II',
  'Shifting Rapid Casting',
  'Magnified Area I',
  'Magnified Area II',
  'Second Wind I',
  'Second Wind III',
  'Prolonged Duration I',
  'Prolonged Duration II',
  'Controlled Destruction',
  'Chaos Attunement',
  'Heightened Curse',
  'Efficiency I',
  'Efficiency II',
  'Unleash',
  'Pierce III',
  'Life Leech I',
  'Chain I',
  'Multishot II',
  'Fire Penetration II'
] as const
const SPANS = [
  [1, 34],
  [35, 67],
  [68, 100]
] as const
const POINTS = 150
/** With a note of its own in each span: the same words in all of them, as the sites write it. */
const GEMS_WITH_NOTES = 20
const PLACES = [
  ['Weapon1', '<rgb(1,2,3)>{Spell damage}\nCast speed'],
  ['Helm1', 'Life and energy shield'],
  ['BodyArmour1', 'As much energy shield as you can buy'],
  ['Boots1', 'Movement speed first'],
  ['Ring1', 'Resistances you still lack']
] as const
/** The app shows no third ring, so these have no place of their own. */
const GENERAL = [
  'Kill one pack at a time until level 80.',
  'Buy the wand first and everything else later.',
  'Keep one flask for the way back to town.',
  'You can swap the last two supports while you level.',
  'Stand still only when nothing is near.',
  'Save your currency for the body armour.'
] as const

const noteOf = (name: string, place: number): string =>
  place === 3
    ? '20'
    : place === 4
      ? name
      : `<bold>{Keep it close}. Use ${name} before the pack reaches you, then walk away from it.`

/** An invented file as big as the ones of the guides: 150 points, 28 skills with two supports each and
 *  84 notes, a good part of them the same words again. */
export function bigPlannerFile(game: PlannerGameData): string {
  const idOf = new Map([...game.gems.values()].toReversed().map((gem) => [gem.name, gem.gameId]))
  const gemId = (name: string): string => {
    const id = idOf.get(name)
    if (!id) {
      throw new Error(`The game's list has no ${name}`)
    }
    return id
  }
  const start = [...game.starts].find(([, names]) => names.includes('Witch'))?.[0] ?? 0
  const nodes = new Map([...game.nodes].map(([id, node]) => [node.id, { ...node, stringId: id }]))
  const taken = new Set([start])
  const way: { stringId: string; isAttribute: boolean }[] = []
  for (const from of taken) {
    for (const link of nodes.get(from)?.links ?? []) {
      const node = nodes.get(link)
      if (way.length < POINTS && node && node.ascendancy === null && !taken.has(link)) {
        if (!game.starts.has(link)) {
          taken.add(link)
          way.push(node)
        }
      }
    }
  }
  const noted = way.flatMap(({ isAttribute }, index) => (isAttribute ? [] : [index])).slice(-3)
  return JSON.stringify({
    name: 'Bruxa do Brejo',
    author: 'Invented',
    ascendancy: 'Witch3',
    passives: way.map(({ stringId }, index) => ({
      id: stringId,
      level_interval: [Math.min(100, 2 + Math.floor((index * 2) / 3)), 100],
      ...(noted.includes(index) && { additional_text: 'Take it only after the first jewel.' })
    })),
    skills: SPANS.flatMap((span) =>
      SKILLS.map((name, place) => ({
        id: gemId(name),
        level_interval: span,
        additional_text: place < GEMS_WITH_NOTES ? noteOf(name, place) : '',
        support_skills: [0, 1].map((other) => ({
          id: gemId(SUPPORTS[(place * 2 + other) % SUPPORTS.length] ?? ''),
          level_interval: span
        }))
      }))
    ),
    inventory_slots: [
      ...SPANS.flatMap((span) =>
        PLACES.map(([id, note], place) => ({
          inventory_id: id,
          level_interval: span,
          // One place changes with the stage, so that only the open one's may be read there.
          additional_text: place === 1 ? `${note}, from level ${span[0]}` : note
        }))
      ),
      ...GENERAL.map((note) => ({
        inventory_id: 'Ring3',
        level_interval: SPANS[2],
        additional_text: note
      }))
    ]
  })
}
