import {
  atlasTool,
  attachmentTool,
  buildTool,
  documentTool,
  filterTool,
  jewelTool,
  notebookTool,
  tradeTool
} from '../../shared/poe2/app-tools'
import { runAtlasTool } from './atlas-tools/atlas-tools-door'
import { runAttachmentTool } from './attachments/attachments-door'
import { personAsks, runBuildTool, stopBuildTools } from './build-tools/build-tools-door'
import { documentsAnswerEnded, runDocumentTool } from './documents/documents-door'
import { runFilterTool } from './filter-tools/filter-tools-door'
import { runGameFileTool, type FileAnswer } from './game-files/game-files'
import { runJewelTool } from './live/jewel-tool'
import { runNotebookTool } from './notebook/notebook-door'
import { stopPcTools } from './pc-tools/pc-tools'
import { runTradeTool, stopTradeTools } from './trade-tools/trade-tools-door'

/** The person pressed Stop, or the conversation closed: reading a file is short, the others are not. */
export function stopAppTools(sessionId: string): void {
  stopBuildTools(sessionId)
  stopTradeTools(sessionId)
  stopPcTools(sessionId)
  documentsAnswerEnded(sessionId, false)
}

/** The person sent a message: the time each answer has for its calculations begins again. */
export const nextAnswer = (sessionId: string): void => personAsks(sessionId)

/** Longer than any tool takes, trade site and all. */
export const MOST_TOOL_MS = 60_000

/** What every AI's door calls. It always answers: an AI left without an answer waits for it forever.
 *  Those that read the PC's files ask for the person's leave; a file they attached needs none; those
 *  that calculate or look for items on sale need none. */
export async function runAppTool(
  tool: string,
  args: unknown,
  sessionId: string
): Promise<FileAnswer> {
  let late: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      toolOf(tool, args, sessionId),
      new Promise<never>((_, reject) => {
        late = setTimeout(() => reject(new Error('it took too long')), MOST_TOOL_MS)
      })
    ])
  } catch (error) {
    // Its name says enough: the message may carry a path of the person's PC.
    console.error('[poe2] a tool of the app did not answer', tool, (error as Error).name)
    return { text: 'The app could not do this now. Say it in one short sentence.', ok: false }
  } finally {
    clearTimeout(late)
  }
}

async function toolOf(tool: string, args: unknown, sessionId: string): Promise<FileAnswer> {
  if (buildTool(tool) !== null) {
    return runBuildTool(tool, args, sessionId)
  }
  const atlas = atlasTool(tool)
  if (atlas !== null) {
    return runAtlasTool(atlas, args, sessionId)
  }
  const filter = filterTool(tool)
  if (filter !== null) {
    return runFilterTool(filter, args, sessionId)
  }
  if (jewelTool(tool) !== null) {
    return runJewelTool(args, sessionId)
  }
  if (documentTool(tool) !== null) {
    return runDocumentTool(args, sessionId)
  }
  if (notebookTool(tool) !== null) {
    return runNotebookTool(args, sessionId)
  }
  if (attachmentTool(tool) !== null) {
    return runAttachmentTool(args, sessionId)
  }
  return tradeTool(tool) === null
    ? runGameFileTool(tool, args, sessionId)
    : runTradeTool(tool, args, sessionId)
}
