// The app's small trees do not bring these three flags of the game's data. A test reads them again from
// Path of Building's own trees, so that a new version of the tree does not leave them behind.

const CHOSEN_INSIDE: ReadonlySet<number> = new Set([
  37, 664, 1718, 4495, 9710, 12795, 18940, 26283, 32952, 37397, 38004, 41875, 49874, 56331, 56618,
  57253, 58379, 59542, 63259
])
const FREE: ReadonlySet<number> = new Set([
  8415, 8478, 9988, 13437, 18262, 18378, 28254, 32805, 46444, 49122
])
/** Taking one of these asks for a choice inside it. */
const ASKS_CHOICE: ReadonlySet<number> = new Set([16433, 34566, 42416, 52395, 57141, 60287])
const NOT_AT_FIRST = 60287
/** These ask for one only since the tree of the release. */
const ASKS_CHOICE_NOW: ReadonlySet<number> = new Set([
  635, 3781, 11312, 15622, 18158, 30726, 36189, 42151, 52121, 57008
])
/** Two of these numbers were common points in the first trees. */
const COMMON_THEN = [664, 8415]
const FIRST_TREES: readonly string[] = ['0_1', '0_2']

const isIn = (list: ReadonlySet<number>, id: number, version: string): boolean =>
  list.has(id) && !(COMMON_THEN.includes(id) && FIRST_TREES.includes(version))

/** Chosen inside another point, which is the one that costs. */
export const isChosenInside = (id: number, version: string): boolean =>
  isIn(CHOSEN_INSIDE, id, version)

/** It comes with the ascendancy, and no trial pays for it. */
export const isFreePoint = (id: number, version: string): boolean => isIn(FREE, id, version)

/** The person picks what it gives, and the build's numbers count nothing of it until then. */
export const asksChoice = (id: number, version: string): boolean =>
  ASKS_CHOICE.has(id)
    ? id !== NOT_AT_FIRST || version !== '0_1'
    : ASKS_CHOICE_NOW.has(id) && !version.startsWith('0_')
