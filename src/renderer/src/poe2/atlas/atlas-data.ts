import { create } from 'zustand'
import { atlasInTwo, type AtlasPackage } from '../../../../shared/poe2/atlas'
import type { AtlasByLanguage } from '../../../../shared/poe2/atlas/atlas-ipc'
import { gameTextsLanguage } from '../preferences/game-texts-language'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useCampaign } from './campaign'

/** `atlas`: null until it is read, and when there is none; names in the language of the person's
 *  game, and what the points do as chosen in Settings.
 *  `pointsRead`: what they marked in it is known. Until then there is nothing to show or change. */
export const useAtlasData = create<{
  atlas: AtlasPackage | null
  pointsRead: boolean
  /** The same Atlas in English, which the recommended order is written in, and in Portuguese. */
  both: AtlasByLanguage | null
}>(() => ({
  atlas: null,
  both: null,
  pointsRead: false
}))

let read: AtlasByLanguage | null = null

function showInLanguage(): void {
  if (read) {
    const choices = usePoe2Preferences.getState()
    useAtlasData.setState({
      both: read,
      atlas: atlasInTwo(read[choices.gameLanguage], read[gameTextsLanguage(choices)])
    })
  }
}

usePoe2Preferences.subscribe((now, before) => {
  if (
    now.gameLanguage !== before.gameLanguage ||
    gameTextsLanguage(now) !== gameTextsLanguage(before)
  ) {
    showInLanguage()
  }
})

export async function loadAtlas(): Promise<void> {
  try {
    read = await window.api.poe2Atlas.getData()
    showInLanguage()
  } catch (error) {
    console.error('[poe2] the Atlas was not read', error)
  }
}

/** The tab is there only with the data and after the campaign. */
export function isAtlasOpen(): boolean {
  const { atlas, pointsRead } = useAtlasData.getState()
  return atlas !== null && pointsRead && useCampaign.getState().answer === 'done'
}

export function useAtlasOpen(): boolean {
  const hasAtlas = useAtlasData((state) => state.atlas !== null && state.pointsRead)
  const done = useCampaign((state) => state.answer === 'done')
  return hasAtlas && done
}
