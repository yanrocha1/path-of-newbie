import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { POE2_TREE_VERSIONS, type Poe2TreeVersion } from '../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { readGlanceAct, readWindowsReport } from '../../../shared/poe2/windows/glance'
import { readQuestion } from '../../../shared/poe2/windows/question'
import {
  POE2_WINDOWS_CHANNELS,
  QUESTION_OUTCOMES,
  readWindowsChange
} from '../../../shared/poe2/windows/windows-state'
import { isTrustedUIRendererMainFrame } from '../../ipc/ui'
import type { GlanceKind } from './glance-window'
import {
  actOnGlance,
  changePoe2Windows,
  glanceWindowOf,
  mayAsk,
  showInPoe2Windows,
  startPoe2Windows,
  viewOf
} from './poe2-windows'
import { loadPoe2Windows, questionDesk } from './window-question'

function onlyApp(event: IpcMainInvokeEvent): void {
  if (!isTrustedUIRendererMainFrame(event)) {
    throw new Error('Blocked by Path of Newbie: only the app window may do this')
  }
}

function onlyGlance(event: IpcMainInvokeEvent): GlanceKind {
  const kind = glanceWindowOf(event.sender)
  if (!kind || event.senderFrame !== event.sender.mainFrame) {
    throw new Error('Blocked by Path of Newbie: only our small windows may do this')
  }
  return kind
}

/** The channels of the second screen and of what is over the game; each says who may use it. */
export function registerPoe2WindowsHandlers(
  readTree: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
): void {
  ipcMain.handle(POE2_WINDOWS_CHANNELS.get, async (event) => {
    onlyApp(event)
    await loadPoe2Windows()
    return startPoe2Windows()
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.change, async (event, raw: unknown) => {
    onlyApp(event)
    const change = readWindowsChange(raw)
    await loadPoe2Windows()
    return changePoe2Windows(change)
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.publish, (event, report: unknown) => {
    onlyApp(event)
    showInPoe2Windows(readWindowsReport(report))
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.answerQuestion, (event, id: unknown, news: unknown) => {
    onlyApp(event)
    const known = (['waiting', ...QUESTION_OUTCOMES] as const).find((entry) => entry === news)
    if (known && typeof id === 'string') {
      questionDesk.settle(id, known)
    }
  })

  ipcMain.handle(POE2_WINDOWS_CHANNELS.look, (event) => {
    return viewOf(onlyGlance(event))
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.ask, (event, question: unknown) => {
    if (!mayAsk(onlyGlance(event))) {
      throw new Error('Blocked by Path of Newbie: this window only shows')
    }
    questionDesk.ask(readQuestion(question))
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.act, (event, act: unknown) => {
    actOnGlance(onlyGlance(event), readGlanceAct(act))
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.tree, (event, raw: unknown) => {
    const version = POE2_TREE_VERSIONS.find((known) => known === raw)
    const kind = onlyGlance(event)
    if ((kind !== 'second' && kind !== 'panel') || !version) {
      throw new Error('Blocked by Path of Newbie: unknown tree')
    }
    return readTree(version)
  })
}
