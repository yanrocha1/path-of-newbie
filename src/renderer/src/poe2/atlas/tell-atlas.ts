import { atlasTold } from '../../../../shared/poe2/atlas/atlas-told'
import { atlasWithin, planSteps } from '../../../../shared/poe2/atlas'
import { savePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { tellOfAtlas } from '../preferences/told-atlas'
import { useBuild } from '../build/current-build'
import { useSettingsPlace } from '../settings/settings-place'
import { useShellPlace } from '../shell/shell-place'
import { useAtlasData } from './atlas-data'
import { toldByGame } from './atlas-from-game'
import { treeProgress } from './atlas-progress'
import { currentAtlasId, tellAtlasAgain, useAtlasStore } from './atlas-store'
import { heldByOther, useGameInAtlas } from './game-in-atlas'
import { isAtlasInDoubt } from './atlas-whose'
import { useCampaign } from './campaign'

function isTabOpen(): boolean {
  const { tab, view } = useShellPlace.getState()
  return tab === 'atlas' && view === 'tabs' && !usePoe2Preferences.getState().panelHidden
}

/** The Atlas as the person sees it now; null while the tab is not there. */
function toldNow(): { told: string; isOpen: boolean } | null {
  const { atlas, pointsRead } = useAtlasData.getState()
  const { character, spoilers } = usePoe2Preferences.getState()
  if (!atlas || !pointsRead || character !== 'build' || useCampaign.getState().answer !== 'done') {
    return null
  }
  // Until the person says whose it is, there are no points to tell of.
  if (isAtlasInDoubt(currentAtlasId()) || useAtlasStore.getState().untold) {
    return null
  }
  const told = atlasTold(atlasWithin(atlas, spoilers), (id) => {
    const state = treeProgress(id)
    const { placed, options, plan } = state
    return {
      placed,
      options,
      told: toldByGame(state),
      held: heldByOther(id),
      steps: planSteps(plan)
    }
  })
  return { told, isOpen: isTabOpen() }
}

/** Marking many points in a row writes once. */
const QUIET_MS = 300

const saveNow = (): void => {
  void savePreferences().catch((error: unknown) => {
    console.error('[poe2] what the AI knows of the Atlas was not saved', error)
  })
}

/** Call it after the choices were read: saving before would write over them. */
export function keepAiToldOfAtlas(): () => void {
  tellOfAtlas(toldNow)
  // An Atlas that is gone, or a campaign that is not over, must not stay in what the AI reads.
  saveNow()
  let waiting: ReturnType<typeof setTimeout> | undefined
  const saveSoon = (): void => {
    clearTimeout(waiting)
    waiting = setTimeout(saveNow, QUIET_MS)
  }
  const tellIfBack = (): void => {
    if (isTabOpen() && !useSettingsPlace.getState().open) {
      tellAtlasAgain()
    }
  }
  const stops = [
    useSettingsPlace.subscribe(tellIfBack),
    usePoe2Preferences.subscribe(tellIfBack),
    useCampaign.subscribe(saveNow),
    useAtlasData.subscribe(saveNow),
    useAtlasStore.subscribe(saveSoon),
    useGameInAtlas.subscribe(saveSoon),
    useBuild.subscribe((now, before) => now.build !== before.build && saveSoon()),
    useShellPlace.subscribe((now, before) => {
      tellIfBack()
      if (now.tab !== before.tab || now.view !== before.view) {
        saveNow()
      }
    })
  ]
  return () => {
    clearTimeout(waiting)
    for (const stop of stops) {
      stop()
    }
  }
}
