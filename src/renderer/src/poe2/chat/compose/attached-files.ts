import { create } from 'zustand'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { withTimeout } from '../../../../../shared/concurrency/promise-timeout-fallback'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import {
  isChatAttachmentStorePath,
  nativeChatAttachmentDisplay
} from '../../../../../shared/native-chat/attachments/native-chat-text-attachment-references'
import { formatNativeChatFileReference } from '../../../../../shared/native-chat/input/composer/agent-image-paste'
import {
  MAX_ATTACHMENT_BYTES,
  MOST_ATTACHMENTS,
  type KeptAttachment
} from '../../../../../shared/poe2/attachments'
import { bringFiles } from '../../bring/bring-store'
import { addPrint, readPrints, setPrints } from './prints'

/** A file waiting to be sent; `kept` is null while the app copies and reads it. */
export type AttachedFile = {
  readonly id: string
  readonly name: string
  readonly kept: KeptAttachment | null
}
export type AttachProblem = {
  readonly why: 'size' | 'count' | 'private' | 'failed' | 'gone' | 'picture' | 'no-pictures'
  readonly name: string
}

const NONE: readonly AttachedFile[] = []

/** The files, by the message box that holds them. Pictures are in `prints.ts`. */
const useFileStore = create<Readonly<Record<string, readonly AttachedFile[]>>>(() => ({}))

export const useAttachedFiles = (scope: string): readonly AttachedFile[] =>
  useFileStore((state) => state[scope]) ?? NONE
export const readAttachedFiles = (scope: string): readonly AttachedFile[] =>
  useFileStore.getState()[scope] ?? NONE
export const setAttachedFiles = (scope: string, files: readonly AttachedFile[]): void =>
  useFileStore.setState({ [scope]: files })

export const hasAttachedFiles = (): boolean =>
  Object.values(useFileStore.getState()).some((files) => files.length > 0)
export const dropAttachedFiles = (): void => useFileStore.setState({}, true)

/** In whatever box it is by now: what is being written may have moved while the app read the file. */
function change(id: string, next: AttachedFile | null): void {
  for (const [scope, files] of Object.entries(useFileStore.getState())) {
    if (files.some((file) => file.id === id)) {
      setAttachedFiles(
        scope,
        files.flatMap((file) => (file.id !== id ? [file] : next ? [next] : []))
      )
    }
  }
}
export const removeAttachedFile = (id: string): void => change(id, null)

async function addFile(scope: string, file: File): Promise<AttachProblem | null> {
  const id = createNonSecureContextUuid()
  const { name } = file
  setAttachedFiles(scope, [...readAttachedFiles(scope), { id, name, kept: null }])
  try {
    // A folder, or a file that is gone by now, fails here.
    const bytes = new Uint8Array(await file.arrayBuffer())
    const kept = await window.api.poe2Attachments.keep({ name, bytes })
    if (kept.ok) {
      const { ok: _, ...facts } = kept
      change(id, { id, name, kept: facts })
      return null
    }
    change(id, null)
    return { why: kept.why, name }
  } catch (error) {
    console.error('[poe2] the file was not attached', error)
    change(id, null)
    return { why: 'failed', name }
  }
}

const isPicture = ({ type }: File): boolean =>
  type.startsWith('image/') && !type.startsWith('image/svg')

async function addOne(
  scope: string,
  file: File,
  takesPictures: boolean
): Promise<AttachProblem | null> {
  if (!isPicture(file)) {
    return addFile(scope, file)
  }
  if (!takesPictures) {
    return { why: 'no-pictures', name: file.name }
  }
  const did = await addPrint(scope, file)
  return did === 'kept'
    ? null
    : did === 'unknown'
      ? addFile(scope, file)
      : { why: 'picture', name: file.name }
}

/** Puts files of any kind, mixed, in the next message. Answers what was left out, and why. */
export async function attach(
  scope: string,
  files: readonly File[],
  takesPictures = true
): Promise<readonly AttachProblem[]> {
  const did = files.map((file) => {
    const held = readPrints(scope).length + readAttachedFiles(scope).length
    return file.size > MAX_ATTACHMENT_BYTES
      ? ({ why: 'size', name: file.name } as const)
      : held >= MOST_ATTACHMENTS
        ? ({ why: 'count', name: file.name } as const)
        : addOne(scope, file, takesPictures)
  })
  return (await Promise.all(did)).filter((problem) => problem !== null)
}

/** What a paste brings. Words copied from a sheet or a document come with a picture of themselves,
 *  and stay words. */
export function filesInPaste(data: Pick<DataTransfer, 'files' | 'getData'>): readonly File[] {
  const files = [...data.files]
  const isPictureOfWords = files.every(
    ({ name, type }) => type.startsWith('image/') && /^image\.\w+$/i.test(name)
  )
  return isPictureOfWords && data.getData('text/plain').trim() !== '' ? [] : files
}

const LOOK_WAITS_MS = 8_000

/** Takes out of the message whatever is no longer on the disk, and says which. */
export async function takeOutMissing(scope: string): Promise<readonly AttachProblem[]> {
  const files = readAttachedFiles(scope)
  const prints = readPrints(scope)
  const paths = [
    ...files.flatMap(({ kept }) => kept?.path ?? []),
    ...prints.map(({ path }) => path)
  ]
  const looked = await withTimeout(window.api.poe2Attachments.look(paths), LOOK_WAITS_MS, null)
  const gone = new Set(looked ? paths.filter((_, at) => looked[at] === null) : [])
  if (gone.size === 0) {
    return []
  }
  const isGone = ({ kept }: AttachedFile): boolean => kept !== null && gone.has(kept.path)
  const isPrintGone = ({ path }: { path: string }): boolean => gone.has(path)
  setAttachedFiles(
    scope,
    readAttachedFiles(scope).filter((file) => !isGone(file))
  )
  setPrints(
    scope,
    readPrints(scope).filter((print) => !isPrintGone(print))
  )
  return [
    ...files.filter(isGone).map(({ name }) => ({ why: 'gone', name }) as const),
    ...prints
      .filter(isPrintGone)
      .map(({ path }) => ({ why: 'gone', name: path.split(/[\\/]/).at(-1) ?? '' }) as const)
  ]
}

/** The message with its files, as Orca's conversation keeps and shows them. */
export function withFiles(text: string, files: readonly AttachedFile[]): string {
  const named = files.flatMap(({ kept }) =>
    kept ? [formatNativeChatFileReference(kept.path)] : []
  )
  return [text.trimEnd(), named.join(' ')].filter(Boolean).join('\n\n')
}

/** The words alone, without the places of the files. */
export const wordsAlone = (message: string): string => nativeChatAttachmentDisplay(message).text

const isBuild = ({ kept }: AttachedFile): boolean => kept?.kind === 'build'

/** Builds and nothing else: the message only hands them over, as a link alone does. */
export const handsFilesOver = (scope: string, text: string): boolean =>
  text.trim() === '' &&
  readPrints(scope).length === 0 &&
  readAttachedFiles(scope).length > 0 &&
  readAttachedFiles(scope).every(isBuild)

/** Takes the builds of the message to the talk that brings one. */
export async function bringAttached(scope: string): Promise<void> {
  const files = readAttachedFiles(scope)
  setAttachedFiles(scope, [])
  const opened = await Promise.all(
    files.map(({ kept }) => (kept ? window.api.poe2Attachments.open(kept.path) : null))
  )
  const all = opened.flatMap((one) =>
    one ? [new File([new Uint8Array(one.bytes)], one.name)] : []
  )
  if (all.length > 0) {
    await bringFiles(all)
  }
}

/** A message that came back to be changed has its files as words: they become files again. */
export async function takeReturnedFiles(scope: string): Promise<void> {
  const { text } = readNativeChatComposerDraft(scope)
  const { text: words, paths } = nativeChatAttachmentDisplay(text)
  if (paths.length === 0 || !paths.every(isChatAttachmentStorePath)) {
    return
  }
  updateNativeChatComposerDraft(scope, { text: words }, 'immediate')
  const held = new Set(readAttachedFiles(scope).map(({ kept }) => kept?.path))
  const back = paths
    .filter((path) => !held.has(path))
    .map((path) => ({
      path,
      file: {
        id: createNonSecureContextUuid(),
        name: path.split(/[\\/]/).at(-1) ?? path,
        kept: null
      }
    }))
  setAttachedFiles(scope, [...readAttachedFiles(scope), ...back.map(({ file }) => file)])
  const facts = await window.api.poe2Attachments
    .look(back.map(({ path }) => path))
    .catch(() => [] as (KeptAttachment | null)[])
  back.forEach(({ file }, at) => {
    const kept = facts[at]
    change(file.id, kept ? { ...file, kept } : null)
  })
}
