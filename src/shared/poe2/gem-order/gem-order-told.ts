import { officialGem } from '../build/game-names'
import { familyOf, knownSource, uncutName, uncutOf } from './uncut-gem'
import type { GemOrder, GemWhy, OrderedGem } from './gem-order'

const WHY: Readonly<Record<GemWhy, string>> = {
  main: 'their main damage',
  'main-skill': 'the main skill',
  'main-ascendancy': 'the main skill, given by the ascendancy: no uncut gem raises it',
  'main-item': 'the main skill, given by an item: no uncut gem raises it',
  'starts-main': 'makes the main skill work',
  'author-main': 'the guide calls it the main one',
  boss: 'for bosses, by the guide',
  counted: 'the build counts it in the total damage',
  'more-minions': 'more minions',
  'more-damage': 'more damage',
  'uses-skills': 'uses other skills',
  weakens: 'weakens the enemy: worth more for its effect than for its level',
  effect: 'worth more for its effect than for its level',
  guard: 'defence: worth more for its effect than for its level',
  move: 'movement: worth more for its effect than for its level',
  ascendancy: 'given by the ascendancy: no uncut gem raises it',
  item: 'given by an item: no uncut gem raises it',
  off: 'turned off in the build'
}

const UNKNOWN = 'not recognised'
/** Never as the file names it: a name nobody knows may be somebody's sentence. */
const nameOf = (name: string): string => officialGem(name) ?? UNKNOWN

/** As the hint of the gem says it: where it comes from, or nothing when the data does not say. */
function comesFrom(name: string, givenBy?: OrderedGem['givenBy']): object {
  const uncut = givenBy ? null : uncutOf(name)
  const source = givenBy ?? knownSource(name)
  return uncut
    ? { needs: `${uncutName(uncut, 'en')} level ${uncut.level}` }
    : source
      ? { comesFrom: source === 'item' ? 'an item' : 'the ascendancy' }
      : { needs: 'not known' }
}

/** Once for each family, however many of its supports the build has. */
function familiesOf(names: readonly string[]): readonly string[] {
  const said = names.map((name) =>
    familyOf(name)
      .map((one) => (one.level === null ? one.name : `${one.name} (${one.level})`))
      .join(', ')
  )
  return [...new Set(said)].filter((family) => family !== '')
}

const skillSaid = ({ name, why, later, givenBy }: OrderedGem): object => ({
  skill: nameOf(name),
  why: why === null ? 'in the order of the guide' : WHY[why],
  ...comesFrom(name, givenBy),
  ...(later === null ? {} : { onlyFromLevel: later })
})

/** Both orders as the Build tab shows them, for the AI. `stage` is of our own words. */
export function gemOrderTold(
  { skills, raise, raiseFirst, nextSupport }: GemOrder,
  stage: string
): object {
  const raised = raise.flatMap((id) => skills.find((skill) => skill.id === id) ?? [])
  return {
    what: 'the order on the Build tab now: a suggestion of the app, for the guide gives none',
    use: 'which gem to raise and which support goes in next: answer as here. Give another order only for a good reason, and say it; when they ask for one, explain it, for the screen stays as it is',
    stage,
    raiseFirst: raiseFirst ? nameOf(raiseFirst.name) : 'none',
    nextSupport: nextSupport
      ? { support: nameOf(nextSupport.support.name), skill: nameOf(nextSupport.skill.name) }
      : 'none',
    raisingNeeds:
      'an uncut gem of a higher level than the gem has now; "needs" is only the lowest that gives it the first time',
    raiseInOrder: raised.map(skillSaid),
    raiseLast: skills.filter(({ id }) => !raise.includes(id)).map(skillSaid),
    supportsInOrder: skills
      .filter(({ supports, sharesWith }) => supports.length > 0 && sharesWith === null)
      .map(({ name, supports }) => ({
        skill: nameOf(name),
        supports: supports.map((support) => ({
          name: nameOf(support.name),
          ...comesFrom(support.name),
          ...(support.isPlaced ? { alreadyIn: true } : {}),
          ...(support.later === null ? {} : { onlyFromLevel: support.later })
        }))
      })),
    supportFamilies: familiesOf(skills.flatMap(({ supports }) => supports.map(({ name }) => name))),
    supportFamiliesAre:
      'supports of one family, each with the level of the uncut gem that gives it',
    alreadyInIs: 'what the player marked with a click: without it, the app does not know'
  }
}
