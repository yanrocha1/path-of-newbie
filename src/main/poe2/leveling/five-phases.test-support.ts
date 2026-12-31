import type { Poe2Build } from '../../../shared/poe2/build'
import { buildOf, data, walk, type Passive } from './guide-from-files.test-support'

const weapon = (base: string, from: number, place: 'Weapon1' | 'Weapon2' = 'Weapon1'): object => ({
  inventory_id: place,
  additional_text: base,
  level_interval: [from, 100]
})
const keyOf = (node: number): string => [...data.nodes].find(([, { id }]) => id === node)![0]
/** The Acolyte's first two points, the second of which gives Into the Breach, and two more. */
const ASCENDANCY = [1347, 50098]

/** An invented guide of five phases: another tree in the middle, a second set of weapons, a gem of the
 *  ascendancy, a cry with more supports than the attack, and more auras than there is Spirit for. */
export function fivePhases(): Poe2Build {
  const road = walk('Monk', 170)
  const ascended = ASCENDANCY.map(keyOf)
  const inSet = (ids: readonly string[], weapon_set: 1 | 2): Passive[] =>
    ids.map((id) => ({ id, weapon_set }))
  return buildOf('Monk3', [
    {
      level: 1,
      points: road.slice(0, 20),
      skills: [['Falling Thunder', 'Rapid Attacks I'], ['Frozen Locus']],
      pieces: [weapon('Wrapped Quarterstaff', 1)]
    },
    {
      level: 16,
      points: [...road.slice(0, 50), ...ascended],
      skills: [
        ['Tempest Bell'],
        ['Falling Thunder', 'Rapid Attacks I'],
        ['Into the Breach', 'Rapid Attacks I'],
        ['Infernal Cry', 'Rapid Attacks I', 'Prolonged Duration I', 'Rage I']
      ],
      pieces: [weapon('Crackling Quarterstaff', 16)]
    },
    {
      level: 41,
      points: [
        ...road.slice(0, 40),
        ...inSet(road.slice(40, 50), 1),
        ...inSet(road.slice(80, 90), 2),
        ...road.slice(90, 110),
        ...ascended
      ],
      skills: [
        ['Ice Strike', 'Rapid Attacks II'],
        ['Into the Breach'],
        ['Herald of Ice'],
        ['Herald of Thunder'],
        ['Wind Dancer'],
        ['Explosive Shot']
      ],
      pieces: [weapon('Barrier Quarterstaff', 41), weapon('Bombard Crossbow', 45, 'Weapon2')]
    },
    {
      level: 66,
      points: [...road.slice(0, 50), ...road.slice(80, 125), ...ascended],
      skills: [['Ice Strike', 'Rapid Attacks II'], ['Into the Breach'], ['Herald of Ice']],
      pieces: [
        weapon('Barrier Quarterstaff', 41),
        weapon('Bombard Crossbow', 45, 'Weapon2'),
        { inventory_id: 'Helm1', unique_name: 'Abyssus' }
      ]
    },
    {
      level: 80,
      points: [...road.slice(0, 50), ...road.slice(80, 150), ...ascended],
      skills: [
        ['Ice Strike', 'Rapid Attacks II', 'Ice Bite I'],
        ['Into the Breach'],
        ['Herald of Ice']
      ],
      pieces: [weapon('Aeonic Quarterstaff', 80), weapon('Bombard Crossbow', 45, 'Weapon2')]
    }
  ])
}
