import type { AgentJournalMessageItem } from '../../../shared/agent-session/journal/agent-session-journal-types'

/** Not a space: OpenCode ignores those before it looks for a command. */
const UNSEEN = '\u200b'

/** The AIs' programs run a message that starts with "/" as a command of their own (tools, folders,
 *  account). Here it is only what the person wrote, so the program must not see it first. */
export function asPlainWords(body: AgentJournalMessageItem): AgentJournalMessageItem {
  const first = body.blocks.findIndex((block) => block.type === 'text' && block.text.trim() !== '')
  const block = body.blocks[first]
  if (block?.type !== 'text' || !block.text.trimStart().startsWith('/')) {
    return body
  }
  return {
    ...body,
    blocks: body.blocks.with(first, { ...block, text: `${UNSEEN}${block.text}` })
  }
}
