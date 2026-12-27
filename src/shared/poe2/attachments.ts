// poe2: files the person puts in the conversation. The window hands over bytes, never a path of the PC,
// and main keeps a copy in Orca's own attachment folder.

export const ATTACHMENT_CHANNELS = {
  keep: 'poe2-attachments:keep',
  look: 'poe2-attachments:look',
  open: 'poe2-attachments:open'
} as const

/** Of one message, pictures too. */
export const MOST_ATTACHMENTS = 10
export const MAX_ATTACHMENT_MB = 20
export const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_MB * 1024 * 1024

export const ATTACHMENT_KINDS = ['image', 'text', 'pdf', 'build', 'other'] as const
/** `other` is what no AI here reads: a program, a shortcut, a sheet, a sound. */
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number]

/** What the app read in a build file; `character` and `level` are empty when only its link is known. */
export type AttachedBuildFacts = {
  readonly name: string
  readonly character: string
  readonly level: number | null
  /** How many builds the file holds. */
  readonly count: number
}

export type KeptAttachment = {
  readonly path: string
  readonly name: string
  readonly kind: AttachmentKind
  readonly build?: AttachedBuildFacts
}

/** `private`: a file of logins, passwords or keys. */
export type AttachmentRefusal = 'private' | 'size' | 'failed'
export type KeepAttachmentResult =
  | ({ readonly ok: true } & KeptAttachment)
  | { readonly ok: false; readonly why: AttachmentRefusal }

export type Poe2AttachmentsApi = {
  keep: (file: { name: string; bytes: Uint8Array }) => Promise<KeepAttachmentResult>
  /** What each copy is, in the same order; null for one no longer on the disk. */
  look: (paths: readonly string[]) => Promise<readonly (KeptAttachment | null)[]>
  /** A copy back, to go to the talk that brings a build; null when it is gone. */
  open: (path: string) => Promise<{ name: string; bytes: Uint8Array } | null>
}

/** Whether this AI can see what is in such a file. Only Claude's program opens a PDF. */
export function canRead(provider: string | undefined, kind: AttachmentKind): boolean {
  return kind === 'pdf' ? provider === 'claude' : kind !== 'other'
}

/** The tool that reads one attached file, for every AI. */
export const ATTACHMENT_TOOLS = ['read_attachment'] as const
export type AttachmentTool = (typeof ATTACHMENT_TOOLS)[number]

const KEY = /^attached-([0-9a-f]{8})(?:\.(\d{1,2}))?$/

/** How the AI names an attached file: by the start of its folder's id, so it lasts as long as the copy. */
export const attachmentKey = (uploadId: string): string =>
  `attached-${uploadId.slice(0, 8).toLowerCase()}`

/** `part` is one of several builds of the file, from 1; null for the file as a whole. */
export function readAttachmentKey(word: string): { start: string; part: number | null } | null {
  const [, start, part] = KEY.exec(word.trim().toLowerCase()) ?? []
  return start ? { start, part: part ? Number(part) : null } : null
}
