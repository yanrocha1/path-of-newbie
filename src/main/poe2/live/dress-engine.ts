import { isJewelSlot, jewelsOf, type OwnPlace } from '../../../shared/poe2/live'
import type { DressedBuild } from '../engine/pob-engine-loan'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { ownBuildXml } from './own-build-xml'
import type { OwnForCopied } from './own-copied'
import { putOn } from './put-on'

/** The person as they are now, and which of their pieces the engine could read. A copied item and what
 *  to look for both go by this, so one never loads again what the other left there. */
export function dressedAs(own: OwnForCopied): DressedBuild<readonly OwnPlace[]> {
  const { stage, level, points, pieces, xml, said, lent } = own
  const phase = level === null ? stage : { ...stage, level }
  // They go in with the tree, so another one of them opens it again.
  const jewels = points ? jewelsOf(pieces) : []
  const text = xml ? fingerprintXml(xml) : null
  return {
    key: JSON.stringify([phase, points?.taken, pieces, text, said]),
    // A level left out would be the one of before.
    base: JSON.stringify([
      { ...phase, level: phase.level === undefined },
      points?.taken,
      text,
      jewels
    ]),
    phase,
    open: (engine, open) => {
      const saved = xml ?? open
      return engine.loadBuild(
        points ? ownBuildXml(saved, stage, points.taken, points.all, jewels, { level }).xml : saved
      )
    },
    dress: async (engine, isAwaited) => {
      // It also takes off all that was put on since the build was loaded.
      await engine.selectPhase(phase)
      const mine: OwnPlace[] = jewels.map(({ slot }) => slot)
      const worn = pieces.filter(({ slot }) => !isJewelSlot(slot))
      const on = await putOn(engine, worn, isAwaited)
      if (on && (points || pieces.length > 0)) {
        const inHand = phase.weaponSet === 2
        await engine.fitAttributes({
          // A piece of the build that stands in for theirs proves nothing.
          isWorn: !lent,
          others: worn
            .filter(({ slot }) => slot.startsWith('Weapon') && slot.endsWith('Swap') !== inHand)
            .map(({ text }) => text),
          ...said
        })
      }
      return on
        ? [...mine, ...worn.map(({ slot }) => slot).filter((slot) => !on.unread.includes(slot))]
        : mine
    }
  }
}
