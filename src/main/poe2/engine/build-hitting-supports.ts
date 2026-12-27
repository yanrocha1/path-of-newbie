import {
  UNCHANGED_PLAN,
  type Poe2HittingSkill,
  type Poe2HittingSwap,
  type Poe2SupportOption,
  type Poe2SupportValues
} from '../../../shared/poe2/engine'
import { measurePlans, supportValues, type SendToEngine } from './pob-engine-readings'

/** The supports of every skill that hits outside the damage of the build, by two numbers that mean
 *  different things. Null when the engine cannot measure the build. */
export async function findHittingSupports(
  send: SendToEngine
): Promise<readonly Poe2HittingSkill[] | null> {
  const today = await measurePlans(send, [UNCHANGED_PLAN])
  if (!today) {
    return null
  }
  const skills: Poe2HittingSkill[] = []
  for (const group of today.hitting) {
    const own = await supportValues(group)(send)
    const whole = own && (await supportValues(group, true)(send))
    if (own && whole) {
      const supports = joined(own, whole)
      skills.push({ group, skill: own.skill, supports })
    }
  }
  return skills
}

function joined(own: Poe2SupportValues, whole: Poe2SupportValues): Poe2HittingSkill['supports'] {
  const all = new Map(
    [...own.supports, ...whole.supports].map((support) => [support.gemId, support])
  )
  return [...all.values()].map(({ swaps: _swaps, ...support }) => {
    const swapsOf = ({ supports }: Poe2SupportValues): Poe2SupportOption['swaps'] =>
      supports.find(({ gemId }) => gemId === support.gemId)?.swaps ?? []
    const places = new Set([...swapsOf(own), ...swapsOf(whole)].map(({ index }) => index))
    const swaps = [...places].map((index): Poe2HittingSwap => {
      const alone = swapsOf(own).find((swap) => swap.index === index)
      const inBuild = swapsOf(whole).find((swap) => swap.index === index)
      return {
        index,
        own: alone?.gain ?? null,
        whileHitting: inBuild?.gain ?? null,
        worse: [...new Set([...(alone?.worse ?? []), ...(inBuild?.worse ?? [])])],
        lacks: inBuild?.lacks ?? alone?.lacks ?? null
      }
    })
    return { ...support, swaps }
  })
}
