import { UNCHANGED_PLAN, type Poe2GemGain, type Poe2UpgradeGain } from '../../../shared/poe2/engine'
import { measurePlans, type SendToEngine } from './pob-engine-readings'
import { asList, asRec, numOrNull } from './pob-engine-upgrade-values'

const worth = ({ damage, toughness }: Poe2UpgradeGain): number => (damage ?? 0) + (toughness ?? 0)

/** What one level of each skill gem gives the whole build. A gem already at the most its character can
 *  use is measured one level below, and what is lost there is what the level gives. */
export async function gemGains(send: SendToEngine): Promise<readonly Poe2GemGain[] | null> {
  const steps = asList(asRec(await send({ op: 'gemLevels' })).gems).flatMap((raw) => {
    const [group, level, most] = [raw.group, raw.level, raw.mostLevel].map(numOrNull)
    if (!group || !level || !most || (level >= most && level < 2)) {
      return []
    }
    const isAtMost = level >= most
    return [
      { group, skill: String(raw.name ?? ''), level: isAtMost ? level - 1 : level + 1, isAtMost }
    ]
  })
  if (steps.length === 0) {
    return []
  }
  const measured = await measurePlans(
    send,
    steps.map(({ group, level }) => ({ ...UNCHANGED_PLAN, gems: [{ group, level }] }))
  )
  return (
    measured &&
    steps.flatMap(({ skill, isAtMost }, at) => {
      const change = measured.plans[at]
      return change ? [{ skill, gain: isAtMost ? -worth(change.gain) : worth(change.gain) }] : []
    })
  )
}
