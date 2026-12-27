import {
  nativeChatReplyCustody,
  readNativeChatReplyTarget,
  restoreNativeChatReplyTarget,
  settleNativeChatReplySend
} from '@/components/native-chat/composer/reply/native-chat-reply-target'
import { withNativeChatReplyContext } from '@/components/native-chat/composer/reply/native-chat-reply-quote'
import type { NativeChatComposerImageAttachment } from '@/components/native-chat/attachments/chips/native-chat-image-attachment'
import { withFiles, type AttachedFile } from './compose/attached-files'
import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'

export type PlainTextTransport = Pick<
  NativeChatStructuredComposerTransport,
  'send' | 'sendOut' | 'sendBlockedReason' | 'onError' | 'onSubmitted'
>

type Next<T> = (previous: readonly T[]) => readonly T[]

/** What came back goes before what was added since. */
const withBack =
  <T extends { readonly id: string }>(back: readonly T[]): Next<T> =>
  (previous) => [...back, ...previous.filter(({ id }) => !back.some((one) => one.id === id))]

/** Sends what the person wrote as words: it never asks Orca whether the text is a command. The
 *  field empties as the message leaves and, if it is refused, gets its words and reply back. */
export async function sendPlainText(input: {
  text: string
  scopeKey: string
  aiName: string
  transport: PlainTextTransport
  setDraft: (next: (previous: string) => string) => void
  prints?: readonly NativeChatComposerImageAttachment[]
  setPrints?: (next: Next<NativeChatComposerImageAttachment>) => void
  files?: readonly AttachedFile[]
  setFiles?: (next: Next<AttachedFile>) => void
  refused: string
}): Promise<boolean> {
  const {
    text,
    scopeKey,
    transport,
    setDraft,
    prints = [],
    setPrints,
    files = [],
    setFiles
  } = input
  const empty = !text.trim() && prints.length === 0 && files.length === 0
  if (empty || transport.sendOut || transport.sendBlockedReason !== undefined) {
    return false
  }
  const reply = readNativeChatReplyTarget(scopeKey)
  const admission = transport.send(
    withNativeChatReplyContext(withFiles(text, files), reply, input.aiName),
    prints
  )
  // The same words twice are one: they may still be there.
  const withWordsBack = (previous: string): string =>
    previous.trim() && previous.trim() !== text.trim()
      ? [text.trim(), previous].filter(Boolean).join('\n\n')
      : text
  if (admission === false) {
    setDraft(withWordsBack)
    transport.onError(input.refused)
    return false
  }
  setDraft((previous) => (previous === text ? '' : previous))
  setPrints?.(() => [])
  setFiles?.(() => [])
  const took = settleNativeChatReplySend(scopeKey, reply?.id)
  const takenAt = nativeChatReplyCustody(scopeKey)
  transport.onError(null)
  transport.onSubmitted?.()
  const accepted = await Promise.resolve(admission).catch(() => false)
  if (accepted !== false) {
    return true
  }
  setDraft(withWordsBack)
  setPrints?.(withBack(prints))
  setFiles?.(withBack(files))
  if (took && reply) {
    restoreNativeChatReplyTarget(scopeKey, reply, takenAt)
  }
  transport.onError(input.refused)
  return false
}
