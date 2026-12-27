import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import type { AgentSessionHistoryResult } from '../../../../shared/agent-session/agent-session-wire'

const HISTORY_ROWS = 200
/** The item may have come before a short question and its answer. */
const MESSAGES_BACK = 5

const CLASS_LINE = /^\s*(?:Item Class|Classe do Item)\s*:/i
const RARITY_LINE = /^\s*(?:Rarity|Raridade)\s*:/i

const SECTION_LINE = /^\s*-{8,}\s*$/

export type PastedItem = {
  readonly text: string
  /** What came after it and is not counted; the person is told. */
  readonly left: readonly string[]
}

/** The game puts no empty line in an item, but a chat may: it still goes on while another section
 *  comes, and then ends at the next empty line. */
function pastedItem(lines: readonly string[]): PastedItem {
  const lastSection = lines.findLastIndex((line) => SECTION_LINE.test(line))
  const end = lines.findIndex((line, index) => index > lastSection && !line.trim())
  const written = (part: readonly string[]): string[] =>
    part.map((line) => line.trim()).filter(Boolean)
  return {
    text: written(end === -1 ? lines : lines.slice(0, end)).join('\n'),
    left: end === -1 ? [] : written(lines.slice(end))
  }
}

/** Each item in a message, as the game copies it. */
export function itemsIn(message: string): readonly PastedItem[] {
  const items: string[][] = []
  for (const line of message.split(/\r?\n/)) {
    const item = items.at(-1)
    const isSecondLine = item?.length === 1 && CLASS_LINE.test(item[0]!)
    if (CLASS_LINE.test(line) || (RARITY_LINE.test(line) && !isSecondLine)) {
      items.push([line])
    } else {
      item?.push(line)
    }
  }
  const byText = new Map(items.map(pastedItem).map((item) => [item.text, item]))
  return [...byText.values()]
}

export type PersonItem = PastedItem | { problem: 'no-item-text' | 'many-items' | 'unreadable-item' }

/** The item the person last pasted before an answer. The AI's own words never count. */
export async function personItem(conversation: string, answerId: string): Promise<PersonItem> {
  const separator = conversation.lastIndexOf(':')
  const target = structuredAgentSessionTargetForHost(conversation.slice(0, separator))
  if (!target) {
    throw new Error('the conversation has no host')
  }
  const { page } = await callStructuredAgentSession<AgentSessionHistoryResult>(
    target,
    'agentSession.history',
    { sessionId: conversation.slice(separator + 1), direction: 'tail', limit: HISTORY_ROWS }
  )
  const answer = page.items.findIndex(({ itemId }) => itemId === answerId)
  const said = page.items.slice(0, Math.max(answer, 0)).flatMap(({ body, shortened }) =>
    body.kind === 'message' && body.role === 'user' && !body.from
      ? [
          {
            shortened,
            words: body.blocks
              .flatMap((block) => (block.type === 'text' ? [block.text] : []))
              .join('\n')
          }
        ]
      : []
  )
  for (const { words, shortened } of said.slice(-MESSAGES_BACK).toReversed()) {
    const [item, another] = itemsIn(words)
    if (item) {
      // A cut item would be measured without some of its lines.
      return shortened
        ? { problem: 'unreadable-item' }
        : another === undefined
          ? item
          : { problem: 'many-items' }
    }
  }
  return { problem: 'no-item-text' }
}
