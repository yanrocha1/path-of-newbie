// poe2: what the window may do with pictures: keep one it was given, and show back one it sent.

import { lstatSync, realpathSync } from 'node:fs'
import path from 'node:path'
import {
  AGENT_SESSION_ATTACHMENTS_DIR_NAME,
  isCommittedAgentSessionAttachmentPath
} from '../../shared/agent-session/agent-session-attachments'
import { isPrintImage, PRINT_MAX_BYTES } from '../../shared/poe2/print-image'

/** The bytes themselves are required, and only they count: Orca would otherwise fall back to whatever
 *  the clipboard holds, which may be private.
 *  Every other field (another server, a file name, a drawn note) is dropped. */
export function onlyPrintImage(raw: unknown): {
  forNativeChatDraft: true
  forStructuredChat: true
  eventImageBytes: Uint8Array
  eventImageOnly: true
} {
  const bytes = (raw as { eventImageBytes?: unknown } | null | undefined)?.eventImageBytes
  if (
    !(bytes instanceof Uint8Array) ||
    bytes.byteLength > PRINT_MAX_BYTES ||
    !isPrintImage(bytes)
  ) {
    throw new Error('Blocked by Path of Newbie IPC policy: not a picture that can be sent')
  }
  return {
    forNativeChatDraft: true,
    forStructuredChat: true,
    eventImageBytes: bytes,
    eventImageOnly: true
  }
}

/** The path when it names a picture in the conversation's own attachments folder, else null. */
export function sentPrintPath(
  request: Record<string, unknown>,
  userDataDir: string
): string | null {
  const { filePath, access, connectionId } = request
  return (access as { kind?: unknown } | null | undefined)?.kind === 'chat-image' &&
    connectionId == null
    ? keptPrintPath(filePath, userDataDir)
    : null
}

/** The real path when it is a picture inside the attachments folder, links followed; else null. */
function keptPrintPath(filePath: unknown, userDataDir: string): string | null {
  if (
    typeof filePath !== 'string' ||
    !/\.(png|jpe?g|webp)$/i.test(filePath) ||
    !isCommittedAgentSessionAttachmentPath(filePath)
  ) {
    return null
  }
  const store = path.join(userDataDir, AGENT_SESSION_ATTACHMENTS_DIR_NAME)
  try {
    const real = realpathSync(filePath)
    const inside = path.relative(realpathSync(store), real)
    const contained = inside !== '' && !inside.startsWith('..') && !path.isAbsolute(inside)
    return contained && lstatSync(filePath).isFile() ? real : null
  } catch {
    return null
  }
}

/** Every request that carries a message, new, queued or edited: its pictures are only those this app
 *  keeps. A skill or a web address would also make the AI program open what the window names. */
export function assertOnlyKeptPrints(value: unknown, userDataDir: string): void {
  if (Array.isArray(value)) {
    value.forEach((each) => assertOnlyKeptPrints(each, userDataDir))
    return
  }
  if (!value || typeof value !== 'object') {
    return
  }
  const { type, path: filePath, url, kind, skills, attachments } = value as Record<string, unknown>
  if (type === 'image-ref' && (url != null || !keptPrintPath(filePath, userDataDir))) {
    throw new Error('Blocked by Path of Newbie IPC policy: not a picture this app keeps')
  }
  // The files an answer to the AI's question names.
  if (
    Array.isArray(attachments) &&
    !attachments.every((each) => keptPrintPath(each, userDataDir) !== null)
  ) {
    throw new Error('Blocked by Path of Newbie IPC policy: not a picture this app keeps')
  }
  if (kind === 'message' && Array.isArray(skills) && skills.length > 0) {
    throw new Error('Blocked by Path of Newbie IPC policy: messages carry no skills')
  }
  Object.values(value).forEach((each) => assertOnlyKeptPrints(each, userDataDir))
}
