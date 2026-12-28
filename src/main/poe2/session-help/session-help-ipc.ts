import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import {
  POE2_SESSION_HELP_CHANNELS as CHANNELS,
  readCleaningChange,
  readNeverSinkPress,
  SESSION_HELP_SEEN,
  type SessionHelp
} from '../../../shared/poe2/session-help'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { appPersonFolders } from '../game-files/app-person-folders'
import { takeTurn } from '../access/once-per-request'
import { filterTool } from '../filter-tools/filter-tool'
import { setFilterTools, setNeverSinkTool } from '../filter-tools/filter-tools-door'
import { neverSinkTool } from '../filter-tools/neversink-tool'
import { isGameFolderOpen } from '../game-files/game-files'
import { onlyApp, quietly } from '../live/live-ipc-guards'
import type { LiveForSession } from '../live/live-for-session'
import { neverSinkShelf } from '../neversink/shelf'
import { neverSinkFetch, neverSinkSite } from '../neversink/site'
import { neverSinkSource } from '../neversink/source'
import type { PriceDesk } from '../prices/price-desk'
import { baseListReader } from './base-list'
import { filterFolder } from './filter-folder'
import { filterSteps } from './filter-steps-file'
import { createSessionHelpDesk, type SessionHelpDesk } from './session-help-desk'
import { helpChoices, vendorLevels } from './session-help-file'

/** The window says yes or no and picks one of the filters main found: never a path, nor a word that
 *  goes into the file. */
export function registerPoe2SessionHelp(
  folder: () => string,
  live: LiveForSession,
  prices: Pick<PriceDesk, 'worthOne'>
): SessionHelpDesk {
  const person = appPersonFolders()
  const askSite = neverSinkFetch(app.isPackaged && POE2_APP_IDENTITY.testCopy !== true, process.env)
  const desk = createSessionHelpDesk({
    choices: helpChoices(folder()),
    levels: vendorLevels(folder()),
    files: filterFolder(person),
    steps: filterSteps(folder()),
    neverSink: neverSinkSource({
      shelf: neverSinkShelf(folder()),
      site: askSite && neverSinkSite(askSite),
      worth: prices.worthOne
    }),
    bases: baseListReader(getPobEngineResourcePaths().pobRoot),
    person: live.person,
    withoutBuild: live.withoutBuild,
    isBuildGone: live.isBuildGone,
    measure: live.measure,
    isGameOpen: live.isGameOpen,
    launchedAt: live.launchedAt,
    changed: (state) => sendToTrustedUIRenderer(CHANNELS.changed, state)
  })
  live.onChanged(desk.follow)
  live.onForget(desk.forget)
  desk.follow()
  desk.watchNeverSink()
  desk.watchGame()
  setFilterTools(
    filterTool({
      desk,
      takeTurn: (sessionId) => takeTurn(sessionId, 'filter'),
      mayRead: isGameFolderOpen
    })
  )
  setNeverSinkTool(
    neverSinkTool({ desk, takeTurn: (sessionId) => takeTurn(sessionId, 'filter-version') })
  )

  const answer = (channel: string, work: (raw: unknown) => Promise<SessionHelp>): void =>
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, raw: unknown) => {
      onlyApp(event)
      return work(raw)
    })
  const yesOrNo = (raw: unknown): boolean => {
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    return raw
  }
  answer(CHANNELS.get, () => desk.get())
  answer(CHANNELS.look, () => quietly(desk.look()))
  answer(CHANNELS.setFilter, async (raw) => quietly(desk.setFilter(yesOrNo(raw))))
  answer(CHANNELS.setVendors, async (raw) => quietly(desk.setVendors(yesOrNo(raw))))
  // Only one of the ids main gave passes.
  answer(CHANNELS.setBase, async (raw) => quietly(desk.setBase(String(raw))))
  answer(CHANNELS.clean, async (raw) => {
    const change = readCleaningChange(raw)
    if (!change) {
      throw new Error('Blocked by Path of Newbie: invalid change of the filter')
    }
    return quietly(desk.clean(change))
  })
  answer(CHANNELS.neverSink, async (raw) => {
    const press = readNeverSinkPress(raw)
    if (!press) {
      throw new Error('Blocked by Path of Newbie: invalid answer')
    }
    return quietly(desk.pressNeverSink(press))
  })
  answer(CHANNELS.seen, async (raw) => {
    const what = SESSION_HELP_SEEN.find((one) => one === raw)
    if (!what) {
      throw new Error('Blocked by Path of Newbie: invalid notice')
    }
    return quietly(desk.seen(what))
  })
  return desk
}
