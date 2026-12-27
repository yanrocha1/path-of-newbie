import { create } from 'zustand'
import type { NativeChatComposerImageAttachment } from '@/components/native-chat/attachments/chips/native-chat-image-attachment'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

export type Print = NativeChatComposerImageAttachment

const NONE: readonly Print[] = []

/** Pictures waiting to be sent, by the message box that holds them. */
const usePrintStore = create<Readonly<Record<string, readonly Print[]>>>(() => ({}))

export function usePrints(scope: string): readonly Print[] {
  return usePrintStore((state) => state[scope]) ?? NONE
}

export function readPrints(scope: string): readonly Print[] {
  return usePrintStore.getState()[scope] ?? NONE
}

export function setPrints(scope: string, prints: readonly Print[]): void {
  usePrintStore.setState({ [scope]: prints })
}

function release(print: Print): void {
  if (print.previewUrl) {
    URL.revokeObjectURL(print.previewUrl)
  }
}

export const hasPrints = (): boolean =>
  Object.values(usePrintStore.getState()).some((prints) => prints.length > 0)

export function dropPrints(): void {
  Object.values(usePrintStore.getState()).flat().forEach(release)
  usePrintStore.setState({}, true)
}

export function removePrint(scope: string, id: string): void {
  readPrints(scope)
    .filter((print) => print.id === id)
    .forEach(release)
  setPrints(
    scope,
    readPrints(scope).filter((print) => print.id !== id)
  )
}

/** Main opens only PNG and JPEG, so any other picture is drawn here first. */
async function asSendable(file: File): Promise<Blob> {
  if (file.type === 'image/png' || file.type === 'image/jpeg') {
    return file
  }
  const picture = await createImageBitmap(file)
  const canvas = new OffscreenCanvas(picture.width, picture.height)
  canvas.getContext('2d')?.drawImage(picture, 0, 0)
  picture.close()
  return canvas.convertToBlob({ type: 'image/png' })
}

/** Pictures Orca returned to its own draft, as when a sent message is edited, come to our field. */
export function takeReturnedPrints(scope: string): void {
  const { images } = readNativeChatComposerDraft(scope)
  if (images.length === 0) {
    return
  }
  updateNativeChatComposerDraft(scope, { images: [] }, 'immediate')
  const held = readPrints(scope)
  const returned = images.filter(
    (image) =>
      image.unavailableName === undefined && !held.some((print) => print.path === image.path)
  )
  setPrints(scope, [...held, ...returned.map(({ id, path }) => ({ id, path }))])
}

/** Where a picture is now: what is being written may have gone to another message box meanwhile. */
const scopeOf = (id: string): string | undefined =>
  Object.entries(usePrintStore.getState()).find(([, prints]) =>
    prints.some((print) => print.id === id)
  )?.[0]

/** Keeps a picture for the next message. `unknown` is one this window cannot draw. */
export async function addPrint(scope: string, file: File): Promise<'kept' | 'unknown' | 'failed'> {
  const id = createNonSecureContextUuid()
  const print = { id, path: '', pending: true, previewUrl: URL.createObjectURL(file) }
  setPrints(scope, [...readPrints(scope), print])
  const leave = (): void => removePrint(scopeOf(id) ?? scope, id)
  const picture = await asSendable(file).catch(() => null)
  if (!picture) {
    leave()
    return 'unknown'
  }
  try {
    const path = await window.api.ui.saveClipboardImageAsTempFile({
      forNativeChatDraft: true,
      forStructuredChat: true,
      eventImageBytes: new Uint8Array(await picture.arrayBuffer())
    })
    const now = scopeOf(id)
    if (path && now !== undefined) {
      setPrints(
        now,
        readPrints(now).map((one) =>
          one.id === id ? { id, path, previewUrl: print.previewUrl } : one
        )
      )
      return 'kept'
    }
    if (path) {
      // The person took it off while it was being kept.
      return 'kept'
    }
  } catch (error) {
    console.error('[poe2] the picture was not kept', error)
  }
  leave()
  return 'failed'
}
