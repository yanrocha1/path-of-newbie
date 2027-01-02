import { lstat, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { MAX_ATTACHMENT_BYTES, type AttachmentKind } from '../../../shared/poe2/attachments'
import { isPrintImage } from '../../../shared/poe2/print-image'
import type { AgentSessionAttachmentStore } from '../../native-chat/agent-session-attachments/agent-session-attachment-store'
import { parseAgentSessionAttachmentStorePath } from '../../native-chat/agent-session-attachments/agent-session-attachment-references'
import { MAX_LINE } from '../game-files/file-tools'
import { isPdf, textIn } from './attachment-rules'

export type AttachmentStore = Pick<
  AgentSessionAttachmentStore,
  'rootDir' | 'storeFile' | 'claimingSessions'
>

export type Held = { readonly path: string; readonly uploadId: string; readonly name: string }

/** Nothing of a long line is lost: it goes on in the next. */
export const wrapped = (text: string): string[] =>
  text
    .split('\n')
    .flatMap((line) =>
      line.length <= MAX_LINE
        ? [line]
        : Array.from({ length: Math.ceil(line.length / MAX_LINE) }, (_, at) =>
            line.slice(at * MAX_LINE, (at + 1) * MAX_LINE)
          )
    )

export function kindOf(bytes: Uint8Array): AttachmentKind {
  return isPrintImage(bytes)
    ? 'image'
    : isPdf(bytes)
      ? 'pdf'
      : textIn(bytes) === null
        ? 'other'
        : 'text'
}

export function heldAt(store: AttachmentStore | null, asked: string): Held | null {
  const stored = store && parseAgentSessionAttachmentStorePath(store.rootDir, asked)
  return stored ? { path: asked, uploadId: stored.uploadId.toLowerCase(), name: stored.name } : null
}

/** Only a plain file of the store, and never what a link there points to. */
export async function bytesOf(
  store: AttachmentStore | null,
  asked: string
): Promise<Uint8Array | null> {
  if (!heldAt(store, asked)) {
    return null
  }
  try {
    const [folder, info] = await Promise.all([lstat(path.dirname(asked)), lstat(asked)])
    return folder.isDirectory() && info.isFile() && info.size <= MAX_ATTACHMENT_BYTES * 2
      ? await readFile(asked)
      : null
  } catch {
    return null
  }
}

/** One of that conversation by the start of its upload, as its messages on the disk say. */
export async function heldBefore(
  store: AttachmentStore | null,
  sessionId: string,
  start: string
): Promise<Held | null> {
  const folders = store ? await readdir(store.rootDir).catch(() => []) : []
  for (const uploadId of folders.filter((folder) => folder.startsWith(start))) {
    const folder = path.join(store!.rootDir, uploadId)
    for (const name of await readdir(folder).catch(() => [])) {
      const one = heldAt(store, path.join(folder, name))
      if (one && (await store!.claimingSessions(one.path)).includes(sessionId)) {
        return one
      }
    }
  }
  return null
}

/** The bytes of the picture number `count` among these files, from 1. */
export async function pictureAmong(
  store: AttachmentStore | null,
  files: readonly Held[],
  count: number
): Promise<Uint8Array | null> {
  let left = count
  for (const { path: at } of files) {
    const bytes = await bytesOf(store, at)
    if (bytes && isPrintImage(bytes) && (left -= 1) === 0) {
      return bytes
    }
  }
  return null
}
