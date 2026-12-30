import type { Poe2Build } from '../../../shared/poe2/build'

/** Fewer passives than this change whole in one evening of the same character. */
const FEWEST_POINTS = 20
const HALF = 0.5

/** Of every stage in the file: choosing another one in Path of Building is not another build. */
const pointsOf = ({ sets }: Poe2Build): ReadonlySet<number> =>
  new Set(
    sets.trees.flatMap(({ nodes, weaponSet1Nodes, weaponSet2Nodes }) => [
      ...nodes,
      ...weaponSet1Nodes,
      ...weaponSet2Nodes
    ])
  )

const skillsOf = ({ sets }: Poe2Build): ReadonlySet<string> =>
  new Set(
    sets.skills.flatMap(({ groups }) =>
      groups
        .filter(({ givenBy }) => !givenBy)
        .flatMap(({ activeGems }) => activeGems.map(({ name }) => name.toLowerCase()))
    )
  )

function shareOf<T>(some: ReadonlySet<T>, others: ReadonlySet<T>, of: number): number {
  return of === 0 ? 0 : [...some].filter((one) => others.has(one)).length / of
}

const ascendancyOf = ({ character }: Poe2Build): string =>
  character.ascendancy === 'None' ? '' : character.ascendancy.toLowerCase()

/** Whether the file has another build now, and not this one after a change. A first ascendancy, new
 *  skills on the same tree and a new tree for the same skills are changes. */
export function isAnotherBuild(now: Poe2Build, next: Poe2Build): boolean {
  if (now.character.className.toLowerCase() !== next.character.className.toLowerCase()) {
    return true
  }
  const ascendancy = ascendancyOf(now)
  if (ascendancy !== '' && ascendancy !== ascendancyOf(next)) {
    return true
  }
  const [points, nextPoints] = [pointsOf(now), pointsOf(next)]
  const [skills, nextSkills] = [skillsOf(now), skillsOf(next)]
  return (
    points.size >= FEWEST_POINTS &&
    shareOf(points, nextPoints, points.size) < HALF &&
    // By the smaller: stages taken out of the file, or added to it, still have the same skills.
    shareOf(skills, nextSkills, Math.min(skills.size, nextSkills.size)) < HALF
  )
}
