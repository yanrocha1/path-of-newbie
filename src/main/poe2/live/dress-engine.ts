import { isJewelSlot, jewelsOf, type OwnPlace } from '../../../shared/poe2/live'
import { hasFallen } from '../engine/pob-engine-guard'
import type { DressedBuild } from '../engine/pob-engine-loan'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { ownBuildXml } from './own-build-xml'
import type { OwnForCopied } from './own-copied'

/** The person as they are now, and which of their pieces the engine could read. A copied item and what
 *  to look for both go by this, so one never loads again what the other left there. */
export function dressedAs(own: OwnForCopied): DressedBuild<readonly OwnPlace[]> {
  const { stage, level, points, pieces, xml } = own
  const phase = level === null ? stage : { ...stage, level }
  // They go in with the tree, so another one of them opens it again.
  const jewels = points ? jewelsOf(pieces) : []
  const text = xml ? fingerprintXml(xml) : null
  return {
    key: JSON.stringify([phase, points?.taken, pieces, text]),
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
        points ? ownBuildXml(saved, stage, points.taken, points.all, jewels).xml : saved
      )
    },
    dress: async (engine, isAwaited) => {
      // It also takes off all that was put on since the build was loaded.
      await engine.selectPhase(phase)
      const mine: OwnPlace[] = jewels.map(({ slot }) => slot)
      for (const { slot, text: raw } of pieces) {
        if (isJewelSlot(slot)) {
          continue
        }
        if (isAwaited?.()) {
          break
        }
        try {
          await engine.swapItem({ slot, raw })
          mine.push(slot)
        } catch (error) {
          // What was already on them went with it: skipped, they would be left with nothing on.
          if (hasFallen(error)) {
            throw error
          }
          console.error('[poe2] a worn piece was not measured', slot, error)
        }
      }
      return mine
    }
  }
}
