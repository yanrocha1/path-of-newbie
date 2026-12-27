import { hydrateNativeChatComposerDrafts } from '@/components/native-chat/drafts/native-chat-composer-draft-load'
import {
  refusedScopes,
  records
} from '@/components/native-chat/drafts/native-chat-composer-draft-memory'
import { nativeChatComposerDraftWritesSettled } from '@/components/native-chat/drafts/native-chat-composer-draft-persistence'
import { deleteNativeChatComposerDraftsWhere } from '@/components/native-chat/drafts/native-chat-composer-draft-removal'
import { BEGINNING } from './chat-selection'
import { dropAttachedFiles, hasAttachedFiles } from './compose/attached-files'
import { dropPrints, hasPrints } from './compose/prints'

/** Words, pictures or files the person left in some conversation, or in a new one, without sending. */
export const hasDrafts = (): boolean =>
  hasPrints() ||
  hasAttachedFiles() ||
  [...records].some(([scope, { text }]) => scope !== BEGINNING && text.trim().length > 0)

/** Gone from every message box at once. True when they are gone from the disk too. */
export async function eraseDrafts(): Promise<boolean> {
  deleteNativeChatComposerDraftsWhere(() => true)
  dropPrints()
  dropAttachedFiles()
  // Those still being read are erased as they arrive.
  await hydrateNativeChatComposerDrafts()
  await nativeChatComposerDraftWritesSettled()
  return refusedScopes.size === 0
}
