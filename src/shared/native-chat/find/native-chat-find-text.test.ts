import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../native-chat-types'
import { nativeChatFindSource, nativeChatFindText } from './native-chat-find-text'

function message(role: 'user' | 'assistant', text: string): NativeChatMessage {
  return {
    id: 'msg-1',
    role,
    source: 'transcript',
    timestamp: 1,
    blocks: [{ type: 'text', text }]
  }
}

describe('nativeChatFindSource with carded text attachments', () => {
  it('excludes hidden carded attachment paths from user find text and returns null for file-only messages', () => {
    const withText = message(
      'user',
      '@"/Users/alex/Downloads/quarterly report 2.pdf" sorry heres the full one'
    )
    const source = nativeChatFindSource(withText)
    expect(source).toBe('sorry heres the full one')
    expect(nativeChatFindText(source!)).toBe('sorry heres the full one')

    const fileOnly = message('user', '@"/Users/alex/Downloads/quarterly report 2.pdf"')
    expect(nativeChatFindSource(fileOnly)).toBeNull()

    const assistant = message('assistant', 'See @"/Users/alex/Downloads/quarterly report 2.pdf"')
    expect(nativeChatFindSource(assistant)).toBe(
      'See @"/Users/alex/Downloads/quarterly report 2.pdf"'
    )
  })
})

// poe2
describe('nativeChatFindSource with what the app hides', () => {
  const block = '```poe2-atlas\n{"tree":1,"steps":[{"point":101,"reason":"Secret Place"}]}\n```'

  it('does not find the words of a block, whole or cut short', () => {
    for (const hidden of [block, block.slice(0, 60)]) {
      expect(nativeChatFindSource(message('assistant', `Try this.\n\n${hidden}`))).toBe('Try this.')
    }
    expect(nativeChatFindSource(message('assistant', block))).toBeNull()
  })

  it('still finds what the person wrote and shows', () => {
    expect(nativeChatFindSource(message('user', block))).toBe(block)
  })
})
