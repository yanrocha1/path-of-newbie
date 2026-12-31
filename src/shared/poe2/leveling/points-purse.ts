import { CAMPAIGN } from './campaign-table'

const WITH_POINTS = CAMPAIGN.rewards.flatMap(({ id, level, gives }) =>
  gives.points ? [{ id, level: level ?? Infinity, points: gives.points }] : []
)
const summed = (some: typeof WITH_POINTS): number => some.reduce((sum, one) => sum + one.points, 0)

/** What the person has to spend. The game never tells which bonuses of the campaign were taken: only what
 *  somebody said, and more points spent than those give, are proof of it. */
export function purseOf(told: ReadonlySet<string>, level: number | null, spent: number) {
  const sure = WITH_POINTS.filter(({ id }) => told.has(id))
  const due = WITH_POINTS.filter((one) => !told.has(one.id) && one.level <= (level ?? 0))
  let proven = level === null ? 0 : spent - (level - 1) - summed(sure)
  const lacking = due
    .toSorted((a, b) => a.level - b.level)
    .find(({ points }) => {
      proven -= points
      return proven < 0
    })
  return {
    /** By this level, with those told; for a level to come, with all the table gives until then. */
    by: (when: number): number =>
      when -
      1 +
      summed(sure) +
      (when > (level ?? 0)
        ? summed(WITH_POINTS.filter((one) => !told.has(one.id) && one.level <= when))
        : 0),
    all: (level ?? 0) - 1 + summed(sure) + summed(due),
    lacking: lacking?.id
  }
}
