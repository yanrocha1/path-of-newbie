import { app, BrowserWindow, dialog, ipcMain, net, type IpcMainInvokeEvent } from 'electron'
import {
  POE2_BUILD_CHANNELS,
  toPoe2BuildErrorCode,
  type Poe2Build,
  type Poe2BroughtNews,
  type Poe2BuildImportResult,
  type Poe2FileImportResult
} from '../../../shared/poe2/build'
import { POE2_FOLLOW_CHANNELS, type NotFollowed } from '../../../shared/poe2/followed-build'
import { isTrustedUIRendererMainFrame, sendToTrustedUIRenderer } from '../../ipc/ui'
import { SwapHistory } from '../swap/swap-history'
import { giveBuildFilesTo } from '../web/web-build-files'
import { BroughtBuilds } from './brought-builds'
import { BuildFollower } from './build-follower'
import { assertAppRenderer, failureResult, LONGEST_ID, withoutPlaces } from './build-ipc-guards'
import { Poe2BuildStore } from './build-store'
import { registerKeptHandlers } from './kept-ipc'
import { appPersonFolders } from '../game-files/app-person-folders'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { MAX_POB_XML_BYTES } from './build-limits'
import { FoundBuilds } from './found-builds'
import { plannerGameDataReader } from './planner-game-data'
import { isZipFile } from './build-zip'
import { othersLetGo } from './let-go'
import { PartsDesk } from './parts-desk'
import { openedFiles, registerPartsHandlers } from './parts-ipc'
import { isPlannerFile, readBuildFile } from './pob-file'

function broadcastPoe2BuildChanged(build: Poe2Build | null): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send(POE2_BUILD_CHANNELS.changed, build)
    }
  }
}

/** The game's planner's files are not followed, however they came. */
const whyNot = (file: string, otherwise: NotFollowed): NotFollowed =>
  isPlannerFile(file) ? 'planner' : otherwise

/** The followed file: a yes or no, and the id of what the main process itself found. Nothing here
 *  takes a place on the disk, and none is ever told. */
function registerFollowHandlers(follower: BuildFollower): void {
  const only = (event: IpcMainInvokeEvent): void => {
    if (!isTrustedUIRendererMainFrame(event)) {
      throw new Error('Blocked by Path of Newbie: only the app window may do this')
    }
  }
  const known = (raw: unknown): string => {
    if (typeof raw !== 'string' || raw.length > LONGEST_ID) {
      throw new Error('Blocked by Path of Newbie: invalid build news')
    }
    return raw
  }
  ipcMain.handle(POE2_FOLLOW_CHANNELS.get, (event) => {
    only(event)
    return withoutPlaces(() => follower.get())
  })
  ipcMain.handle(POE2_FOLLOW_CHANNELS.setOn, (event, raw: unknown) => {
    only(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    return withoutPlaces(() => follower.setOn(raw))
  })
  ipcMain.handle(POE2_FOLLOW_CHANNELS.readNow, (event) => {
    only(event)
    return withoutPlaces(() => follower.readNow())
  })
  ipcMain.handle(POE2_FOLLOW_CHANNELS.take, (event, raw: unknown) => {
    only(event)
    const id = known(raw)
    return withoutPlaces(() => follower.take(id))
  })
  ipcMain.handle(POE2_FOLLOW_CHANNELS.keep, (event, raw: unknown) => {
    only(event)
    const id = known(raw)
    return withoutPlaces(() => follower.keep(id))
  })
}

/** Registers main-process IPC for reading, importing, storing and broadcasting PoE 2 builds. */
export function registerPoe2BuildHandlers(): Poe2BuildStore {
  const plannerData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
  const store = new Poe2BuildStore({
    plannerData,
    userDataDir: app.getPath('userData'),
    fetchDeps: { isOnline: () => net.isOnline() },
    onKept: (kept) => sendToTrustedUIRenderer(POE2_BUILD_CHANNELS.keptChanged, kept),
    onChanged: broadcastPoe2BuildChanged
  })

  const history = new SwapHistory(() => store.original.folder())
  const follower = new BuildFollower({
    // The file is of the original, also while the screens are on another path.
    store: store.original,
    behind: (xml) => history.behind(xml),
    changed: (state) => sendToTrustedUIRenderer(POE2_FOLLOW_CHANNELS.changed, state)
  })
  app.once('will-quit', () => follower.close())
  registerFollowHandlers(follower)

  const brought = new BroughtBuilds(store.getUserDataDir(), plannerData)
  const desk = new PartsDesk({ store, brought, history, game: plannerData })

  /** Without the following, the build is still there: it only has to be brought again by hand. */
  async function importAndFollow(
    place: string,
    text: string,
    fileName: string
  ): Promise<Poe2Build> {
    const build = await store.importText(text, fileName)
    await follower.follow(place, build, text).catch((error: unknown) => {
      console.error('[poe2] the build file is not followed', error)
    })
    await othersLetGo(store.original, place)
    return build
  }

  ipcMain.handle(POE2_BUILD_CHANNELS.getCurrent, (event) => {
    assertAppRenderer(event.sender)
    return withoutPlaces(() => store.getCurrent())
  })

  ipcMain.handle(
    POE2_BUILD_CHANNELS.importCode,
    async (event, rawCode: unknown): Promise<Poe2BuildImportResult> => {
      assertAppRenderer(event.sender)
      if (typeof rawCode !== 'string') {
        return { ok: false, error: { code: 'invalid-code' } }
      }
      try {
        const build = await store.importCode(rawCode)
        return { ok: true, build }
      } catch (error) {
        return failureResult(error)
      }
    }
  )

  ipcMain.handle(
    POE2_BUILD_CHANNELS.importLink,
    async (event, rawUrl: unknown): Promise<Poe2BuildImportResult> => {
      assertAppRenderer(event.sender)
      if (typeof rawUrl !== 'string') {
        return { ok: false, error: { code: 'link-not-accepted' } }
      }
      try {
        const build = await store.importLink(rawUrl)
        return { ok: true, build }
      } catch (error) {
        return failureResult(error)
      }
    }
  )

  ipcMain.handle(POE2_BUILD_CHANNELS.importFile, async (event): Promise<Poe2FileImportResult> => {
    assertAppRenderer(event.sender)
    const ownerWindow = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const dialogOptions: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Path of Exile 2, Path of Building', extensions: ['build', 'xml', 'zip'] }]
    }
    const picked = ownerWindow
      ? await dialog.showOpenDialog(ownerWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, cancelled: true }
    }
    try {
      const place = picked.filePaths[0]!
      if (picked.filePaths.length > 1 || isZipFile(place)) {
        return { ok: false, files: await desk.keep(await openedFiles(picked.filePaths)) }
      }
      // Picked by the person themself, a link or another PC's file is read, but not followed.
      const file = await readBuildFile(place).catch(() => null)
      if (file) {
        return { ok: true, build: await importAndFollow(place, file.text, file.fileName) }
      }
      const build = await store.importFile(place)
      await follower.cannotFollow(build, whyNot(place, 'place'))
      await othersLetGo(store.original, place)
      return { ok: true, build }
    } catch (error) {
      return failureResult(error)
    }
  })

  ipcMain.handle(
    POE2_BUILD_CHANNELS.importDropped,
    async (event, rawName: unknown, text: unknown): Promise<Poe2BuildImportResult> => {
      assertAppRenderer(event.sender)
      // A shortcut, a folder or any other file is not read, whatever its text says.
      const named = typeof rawName === 'string' && rawName.length <= 260 ? rawName : ''
      const fileName = named.split(/[\\/]/).at(-1) ?? ''
      if (typeof text !== 'string' || !/\.(?:build|xml)$/i.test(fileName)) {
        return { ok: false, error: { code: 'bad-file' } }
      }
      if (text.length > MAX_POB_XML_BYTES) {
        return { ok: false, error: { code: 'too-large' } }
      }
      try {
        const build = await store.importText(text, fileName)
        await follower.cannotFollow(build, whyNot(fileName, 'dropped'))
        await othersLetGo(store.original, fileName)
        return { ok: true, build }
      } catch (error) {
        return failureResult(error)
      }
    }
  )

  const found = new FoundBuilds(() => appPersonFolders().documents, plannerData)

  ipcMain.handle(POE2_BUILD_CHANNELS.listFound, (event) => {
    assertAppRenderer(event.sender)
    return withoutPlaces(() => found.list())
  })

  ipcMain.handle(
    POE2_BUILD_CHANNELS.importFound,
    async (event, id: unknown): Promise<Poe2BuildImportResult> => {
      assertAppRenderer(event.sender)
      try {
        const { file, fileName, text } = await found.read(id)
        return { ok: true, build: await importAndFollow(file, text, fileName) }
      } catch (error) {
        return failureResult(error)
      }
    }
  )

  const tellBrought = (news: Poe2BroughtNews): void =>
    sendToTrustedUIRenderer(POE2_BUILD_CHANNELS.brought, news)
  giveBuildFilesTo({
    arrived: (kept) => {
      brought.add(kept).then(
        (id) => tellBrought({ id }),
        (error: unknown) => tellBrought({ error: toPoe2BuildErrorCode(error) })
      )
    },
    failed: (error) => tellBrought({ error })
  })

  ipcMain.handle(POE2_BUILD_CHANNELS.listBrought, (event) => {
    assertAppRenderer(event.sender)
    return withoutPlaces(() => brought.list())
  })

  ipcMain.handle(
    POE2_BUILD_CHANNELS.importBrought,
    async (event, id: unknown, beside: unknown): Promise<Poe2BuildImportResult> => {
      assertAppRenderer(event.sender)
      try {
        const { fileName, text, site, guide } = await brought.read(id)
        const build = await store.importText(text, fileName, {
          site,
          guide,
          ...(beside === true && { into: null })
        })
        await follower.cannotFollow(build, 'planner')
        return { ok: true, build }
      } catch (error) {
        return failureResult(error)
      }
    }
  )

  registerPartsHandlers({ desk, found, follower })
  registerKeptHandlers(store)

  ipcMain.handle(POE2_BUILD_CHANNELS.clear, async (event): Promise<void> => {
    assertAppRenderer(event.sender)
    await withoutPlaces(() => store.clear())
  })

  return store
}
