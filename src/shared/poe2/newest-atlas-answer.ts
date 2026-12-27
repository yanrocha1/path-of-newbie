import type { AgentJournalRenderItem } from '../agent-session/journal/agent-session-journal-types'
import { ATLAS_BLOCK, readAtlasBlock } from './atlas/atlas-block'

type Row = Pick<AgentJournalRenderItem, 'itemId' | 'body' | 'sequence' | 'agentId'>

export type NewestAtlasAnswer = {
  readonly id: string
  /** Its place in the conversation. */
  readonly at: number
}

/** The last answer that proposed Atlas steps, right or wrong: only its card can still decide. */
export function newestAtlasAnswer(
  items: readonly Row[],
  stopped: ReadonlySet<string>
): NewestAtlasAnswer | null {
  for (const { itemId, body, sequence, agentId } of items.toReversed()) {
    if (body.kind === 'message' && body.role === 'assistant' && agentId === undefined) {
      const words = body.blocks
        .flatMap((block) => (block.type === 'text' ? [block.text] : []))
        .join('\n')
      if (
        (words.includes(ATLAS_BLOCK) || words.includes('"steps"')) &&
        readAtlasBlock(words, false, stopped.has(itemId)).suggestion !== undefined
      ) {
        return { id: itemId, at: sequence }
      }
    }
  }
  return null
}
