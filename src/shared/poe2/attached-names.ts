import {
  chatTextAttachmentName,
  isChatAttachmentStorePath,
  nativeChatAttachmentDisplay
} from '../native-chat/attachments/native-chat-text-attachment-references'

/** A message's words without the places of its files; of one that only brings files, their names. */
export function attachedNamesForPlaces(message: string): string {
  const { text, paths } = nativeChatAttachmentDisplay(message)
  const stored = paths.filter(isChatAttachmentStorePath)
  if (stored.length === 0 || stored.length < paths.length) {
    return message
  }
  return text.trim() ? text : stored.map((path) => chatTextAttachmentName(path)).join(', ')
}
