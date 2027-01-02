import type { ReadBuild } from '../build/build-files'
import { FileRefused } from '../game-files/folder-jail'
import type { FileAnswer } from '../game-files/game-files'
import type { AttachmentDesk } from './attachment-desk'
import type { AttachedPhase } from './given-files'

// What each AI's door asks of the files the person attached. Without the holder nothing is read.

let desk: AttachmentDesk | null = null

export function setAttachments(next: AttachmentDesk | null): void {
  desk = next
}

export async function runAttachmentTool(args: unknown, sessionId: string): Promise<FileAnswer> {
  const refused = (text: string): FileAnswer => ({ text, ok: false })
  if (!desk) {
    return refused('Files cannot be read now.')
  }
  try {
    return { text: await desk.read(sessionId, args), ok: true }
  } catch (error) {
    if (error instanceof FileRefused) {
      return refused(error.message)
    }
    console.error('[poe2] an attached file was not read', error)
    return refused('The file could not be read now.')
  }
}

export const attachmentsTold = async (
  sessionId: string,
  words: string,
  provider: string | undefined
): Promise<string | null> => desk?.told(sessionId, words, provider) ?? null

export const attachedBuild = async (
  sessionId: string,
  written: string
): Promise<{ name: string; read: () => Promise<ReadBuild> } | null> =>
  desk?.build(sessionId, written) ?? null

export const attachedPhase = async (
  sessionId: string,
  written: string
): Promise<AttachedPhase | null> => desk?.phase(sessionId, written) ?? null

export const attachedPicture = async (
  sessionId: string,
  written: string
): Promise<Uint8Array | null> => desk?.picture(sessionId, written) ?? null

export const attachedPhases = async (sessionId: string): Promise<readonly AttachedPhase[]> =>
  desk?.phases(sessionId) ?? []

export const mayOpenAttachment = async (sessionId: string, file: string): Promise<boolean> =>
  desk?.mayOpen(sessionId, file) ?? false

/** Whether `mayOpenAttachment` already said yes; for who cannot wait. */
export const isAttachmentOpen = (sessionId: string, file: string): boolean =>
  desk?.isOpen(sessionId, file) ?? false
