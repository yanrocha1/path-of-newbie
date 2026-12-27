import { ipcMain, type WebContents } from 'electron'
import { readNothing, readPressedPage, readWebAnswer, WEB_CHANNELS } from '../../../shared/poe2/web'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { pressedByPerson } from './trade-outside'
import { forgetSites } from './web-forget'
import { answerQuestion } from './web-questions'

function onlyTheApp(sender: WebContents): void {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized renderer for the Browser tab')
  }
}

/** The Browser tab's only ways in: the person's answer to a question main itself asked, "log me out
 *  of every site", and that the person moved a page. */
export function registerPoe2WebHandlers(): void {
  ipcMain.handle(WEB_CHANNELS.answer, (event, ...args: unknown[]) => {
    onlyTheApp(event.sender)
    answerQuestion(...readWebAnswer(args))
  })
  ipcMain.handle(WEB_CHANNELS.forgetSites, (event, ...args: unknown[]) => {
    onlyTheApp(event.sender)
    readNothing(args)
    return forgetSites()
  })
  ipcMain.handle(WEB_CHANNELS.pressed, (event, ...args: unknown[]) => {
    onlyTheApp(event.sender)
    pressedByPerson(...readPressedPage(args))
  })
}
