import type { AgentJournalRenderItem } from '../agent-session/journal/agent-session-journal-types'

const LINK = /https?:\/\/|\bwww\.\w|\b(pobb\.in|poe\.ninja|poe2db\.tw)\b/i
/** Nobody types this much at once in a question; it was pasted. */
const LONG = 700
const MANY_LINES = 12

/** Whether what the person sent, or is about to, came from somewhere else. */
export function isFromOutside(text: string): boolean {
  return LINK.test(text) || text.length >= LONG || text.split('\n').length >= MANY_LINES
}

/** Tools that bring into the conversation what someone else wrote. */
const BRINGS_TEXT =
  /^(web_?(fetch|search)|fetch|search|read|grep|read_file|search_files|read_attachment)$/i

/** Whether a conversation holds text nobody here wrote: a guide, a page, a file. */
export function hasOutsideText(items: readonly Pick<AgentJournalRenderItem, 'body'>[]): boolean {
  return items.some(({ body }) => {
    if (body.kind === 'tool-call') {
      return BRINGS_TEXT.test(body.name.replace(/^mcp__\w+?__|^game_files_/, ''))
    }
    return (
      body.kind === 'message' &&
      body.role === 'user' &&
      isFromOutside(
        body.blocks.map((block) => (block.type === 'text' ? block.text : '')).join('\n')
      )
    )
  })
}
