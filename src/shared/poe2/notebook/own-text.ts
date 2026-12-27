import { nativeChatAttachmentDisplay } from '../../native-chat/attachments/native-chat-text-attachment-references'
import { withoutAtlasBlock } from '../atlas/atlas-block'
import { withoutCopiedText, withoutQuotes } from '../chat/asked-to-remember'
import { LONGEST_SAID } from '../notebook'

/** The person's own words in a message: without attachments, items, code and quotes. Empty when it is so
 *  long that somebody else may have written it. */
export function ownText(message: string): string {
  const own = withoutQuotes(
    withoutAtlasBlock(withoutCopiedText(nativeChatAttachmentDisplay(message).text))
  ).trim()
  return own.length > LONGEST_SAID ? '' : own
}
