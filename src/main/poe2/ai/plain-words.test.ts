import { describe, expect, it } from 'vitest'
import type { AgentJournalMessageItem } from '../../../shared/agent-session/journal/agent-session-journal-types'
import { claudeDispatchInvokesSlashCommand } from '../../claude/structured/dispatch/claude-structured-dispatch-content'
import { asPlainWords } from './plain-words'

const message = (...texts: string[]): AgentJournalMessageItem => ({
  kind: 'message',
  role: 'user',
  blocks: texts.map((text) => ({ type: 'text' as const, text }))
})

describe('asPlainWords', () => {
  it.each(['/mcp', '/clear', '  /compact now', '\n/init'])(
    'keeps %j from being a command',
    (text) => {
      const { blocks } = asPlainWords(message(text))
      const [sent] = blocks
      expect(sent?.type === 'text' && sent.text.trim().startsWith('/')).toBe(false)
      expect(sent?.type === 'text' && sent.text.endsWith(text)).toBe(true)
      expect(claudeDispatchInvokesSlashCommand(blocks)).toBe(false)
    }
  )

  it('looks past empty text to the words that count', () => {
    expect(asPlainWords(message('', '/mcp')).blocks[1]).toEqual({
      type: 'text',
      text: '\u200b/mcp'
    })
  })

  it('leaves every other message as it is', () => {
    const body = message('How much is 1/2?')
    expect(asPlainWords(body)).toBe(body)
  })
})
