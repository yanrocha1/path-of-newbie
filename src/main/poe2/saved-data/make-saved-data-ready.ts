import { app } from 'electron'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'

/** Never done when the person chooses to close: the app leaves with nothing touched. Without a window
 *  there is nobody to ask, and it opens as it always did. */
export async function makeSavedDataReady(isWithoutWindow: boolean): Promise<void> {
  const [{ openSavedData }, { askAboutSavedData }] = await Promise.all([
    import('./open-saved-data'),
    import('./saved-data-dialog')
  ])
  const folder = app.getPath('userData')
  const since = new Date()
  const isReady = await openSavedData({
    folder,
    version: POE2_APP_IDENTITY.version,
    ask: async (worry, version) =>
      isWithoutWindow ? 'open' : askAboutSavedData(folder, worry, version)
  })
  if (!isReady) {
    app.exit(0)
    await new Promise<never>(() => {})
  }
  const [{ rightAttributes }, { plannerGameDataReader }, { getPobEngineResourcePaths }] =
    await Promise.all([
      import('./right-attributes'),
      import('../build/planner-game-data'),
      import('../engine/pob-engine-paths')
    ])
  await rightAttributes({
    folder,
    version: POE2_APP_IDENTITY.version,
    game: plannerGameDataReader(getPobEngineResourcePaths().pobRoot),
    since
  })
}
