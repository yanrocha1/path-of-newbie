import { expect, it } from 'vitest'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import { nativeChatRowCopyText } from './native-chat-message-copy-text'

const answer = (text: string): NativeChatMessage => ({
  id: 'answer-1',
  role: 'assistant',
  source: 'transcript',
  timestamp: 1,
  blocks: [{ type: 'text', text }]
})
const CUT =
  'Try this.\n\n```poe2-atlas\n{"tree":1,"title":"Secret Boss","note":"Secret\nPlace, and so'

// poe2
it('copies an interrupted answer without what its block left open', () => {
  expect(nativeChatRowCopyText(answer(CUT), true)).toBe('Try this.')
})

it('copies an answer that got to its end without its block, and with the words after it', () => {
  const whole = 'Try this.\n\n```poe2-atlas\n{"tree":1,"steps":[]}\n```\n\nShall I go on?'
  expect(nativeChatRowCopyText(answer(whole))).toMatch(/^Try this\.\s+Shall I go on\?$/)
})
