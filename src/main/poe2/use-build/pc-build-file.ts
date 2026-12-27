import { realpath } from 'node:fs/promises'
import path from 'node:path'
import { decideForChat } from '../access/ai-access'
import { mayReadFile, mayShowText } from '../game-files/file-rules'
import { decodeText, FileRefused, readInside } from '../game-files/folder-jail'
import { READING_OFF, readBuildFile } from '../game-files/game-files'

const NOT_HERE =
  'The app may not read that file from this conversation. Ask the player, in one short sentence, to attach it here.'

/** A build file of the PC the AI named: anywhere this conversation may already read, else only in the
 *  game's folders the person allowed. The AI gets none of its text. */
export async function readPcBuild(
  asked: string,
  sessionId: string
): Promise<{ fileName: string; text: string }> {
  if (
    !path.isAbsolute(asked) ||
    decideForChat(sessionId, { kind: 'read', paths: [asked] }).does !== 'allow'
  ) {
    return readBuildFile(asked, sessionId).catch((error: unknown) => {
      const isAsking = error instanceof FileRefused && error.message === READING_OFF
      throw path.isAbsolute(asked) && error instanceof FileRefused && !isAsking
        ? new FileRefused(`${error.message} ${NOT_HERE}`)
        : error
    })
  }
  const fileName = path.basename(asked)
  const folder = await realpath(path.dirname(asked)).catch(() => {
    throw new FileRefused('That folder does not exist.')
  })
  // The folder may lead elsewhere: the place it really is needs the same leave.
  const real = path.join(folder, fileName)
  if (
    decideForChat(sessionId, { kind: 'read', paths: [real] }).does !== 'allow' ||
    !mayReadFile([fileName])
  ) {
    throw new FileRefused(NOT_HERE)
  }
  const text = decodeText(await readInside(folder, [fileName])).replace(/^\uFEFF/, '')
  if (!mayShowText([fileName], text)) {
    throw new FileRefused('That file is private.')
  }
  return { fileName, text }
}
