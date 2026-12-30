import type { Poe2Build } from '../../../shared/poe2/build'

/** Of the points it had, or of the skills in both: with this much of one, the other may be all new. */
const NEARLY_ALL = 0.75
/** Otherwise what both kept, added, has to reach this; more when the ascendancy is another too. */
const ENOUGH = 1
const ENOUGH_FOR_ASCENDANCY = 1.5

type Tree = Poe2Build['sets']['trees'][number]
const pointsIn = ({ nodes, weaponSet1Nodes, weaponSet2Nodes }: Tree): ReadonlySet<number> =>
  new Set([...nodes, ...weaponSet1Nodes, ...weaponSet2Nodes])

const skillsOf = ({ sets }: Poe2Build): ReadonlySet<string> =>
  new Set(
    sets.skills.flatMap(({ groups }) =>
      groups
        .filter(({ givenBy }) => !givenBy)
        .flatMap(({ activeGems }) => activeGems.map(({ name }) => name.toLowerCase()))
    )
  )

const inBoth = <T>(some: ReadonlySet<T>, others: ReadonlySet<T>): number =>
  [...some].filter((one) => others.has(one)).length

/** Of the larger one, so a small part of it is not taken for it. */
const shared = <T>(one: ReadonlySet<T>, other: ReadonlySet<T>): number =>
  one.size + other.size === 0 ? 1 : inBoth(one, other) / Math.max(one.size, other.size)

/** How much of the old tree is in the new one. Only some of the stages it had is still all of it. */
function treeKept(now: Poe2Build, next: Poe2Build): number | null {
  const [stages, left] = [now, next].map(({ sets }) =>
    sets.trees.map(pointsIn).filter(({ size }) => size > 0)
  )
  const [old, came] = [stages, left].map((all) => new Set(all.flatMap((one) => [...one])))
  if (old.size === 0) {
    return null
  }
  const [had, has] = [skillsOf(now), skillsOf(next)]
  const isStageOfIt =
    left.length > 0 &&
    inBoth(has, had) === has.size &&
    left.every((one) => stages.some((stage) => shared(one, stage) >= NEARLY_ALL))
  return isStageOfIt ? 1 : inBoth(old, came) / old.size
}

const NO_ASCENDANCY = new Set(['', 'none'])
/** One ascendancy, by two names. */
const LICHES = new Set(['lich', 'abyssal lich'])

function isOtherAscendancy(now: Poe2Build, next: Poe2Build): boolean {
  const [one, other] = [now, next].map(({ character }) => character.ascendancy.toLowerCase())
  return (
    one !== other &&
    !NO_ASCENDANCY.has(one) &&
    !NO_ASCENDANCY.has(other) &&
    !(LICHES.has(one) && LICHES.has(other))
  )
}

/** How much `next` is `now` after a change; null when it is another build. In doubt it is another: then
 *  the list has one more, while the other mistake loses a build. */
export function likeness(now: Poe2Build, next: Poe2Build): number | null {
  if (now.character.className.toLowerCase() !== next.character.className.toLowerCase()) {
    return null
  }
  const [had, has] = [skillsOf(now), skillsOf(next)]
  const tree = treeKept(now, next) ?? (had.size === 0 ? 1 : inBoth(had, has) / had.size)
  // Nothing to say by the skills while it had none.
  const skills = had.size === 0 ? tree : shared(had, has)
  const alike = tree + skills
  const isSame = isOtherAscendancy(now, next)
    ? alike >= ENOUGH_FOR_ASCENDANCY
    : alike >= ENOUGH || tree >= NEARLY_ALL || skills >= NEARLY_ALL
  return isSame ? alike : null
}

/** From 0 to 2, and the same both ways: a small build inside a bigger one is far from it. */
export const closeness = (one: Poe2Build, other: Poe2Build): number => {
  const [points, others] = [one, other].map(
    ({ sets }) => new Set(sets.trees.flatMap((tree) => [...pointsIn(tree)]))
  )
  return shared(points, others) + shared(skillsOf(one), skillsOf(other))
}

/** Nearly all it had is still there. */
export const isGrownFrom = (now: Poe2Build, next: Poe2Build): boolean =>
  (treeKept(now, next) ?? 1) >= NEARLY_ALL

export const isAnotherBuild = (now: Poe2Build, next: Poe2Build): boolean =>
  likeness(now, next) === null
