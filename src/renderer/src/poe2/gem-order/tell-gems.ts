import { phaseShown, phasesOf } from '../../../../shared/poe2/build/phases'
import { gemOrderTold } from '../../../../shared/poe2/gem-order'
import { stageSaid } from '../../../../shared/poe2/live/live-told'
import { stageKey } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { ownLevelNow } from '../build/shown-character'
import { useLive as useLog } from '../live/live-store'
import { useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { savePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { tellOfGems } from '../preferences/told-gems'
import { gainsShown, useGemGains } from './gem-gains'
import { placedIn, useGemMarks, whoPlays } from './gem-marks-store'
import { orderOf } from './gem-order-now'

/** The same order the Build tab shows now, or null with no build of the person's own. */
function toldNow(): object | null {
  const { build, selection, told } = useBuild.getState()
  if (!build || !selection || !told || usePoe2Preferences.getState().character !== 'build') {
    return null
  }
  const phases = phasesOf(build)
  const order = orderOf(build, selection, {
    level: ownLevelNow(),
    gains: gainsShown(useGemGains.getState().shown, stageKey(told.key, selection)),
    placed: placedIn(useGemMarks.getState().marks, ownerOf(build), whoPlays())
  })
  return order.skills.length > 0
    ? gemOrderTold(order, stageSaid(phases, phaseShown(phases, selection)))
    : null
}

/** Marking many supports in a row writes once. */
const QUIET_MS = 300

/** Call it after the choices were read: saving before would write over them. */
export function keepAiToldOfGems(): () => void {
  tellOfGems(toldNow)
  let last = JSON.stringify(toldNow())
  let waiting: ReturnType<typeof setTimeout> | undefined
  const saveSoon = (): void => {
    clearTimeout(waiting)
    waiting = setTimeout(() => {
      const next = JSON.stringify(toldNow())
      if (next === last) {
        return
      }
      last = next
      void savePreferences().catch((error: unknown) => {
        console.error('[poe2] what the AI knows of the order of the gems was not saved', error)
      })
    }, QUIET_MS)
  }
  const stops = [
    useBuild.subscribe(saveSoon),
    useGemMarks.subscribe(saveSoon),
    useGemGains.subscribe((now, before) => now.shown !== before.shown && saveSoon()),
    useLive.subscribe(saveSoon),
    useLog.subscribe(saveSoon)
  ]
  return () => {
    clearTimeout(waiting)
    stops.forEach((stop) => stop())
    tellOfGems(() => null)
  }
}
