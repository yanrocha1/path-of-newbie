import { describe, expect, it } from 'vitest'
import { answerFailure, needsNewChat } from './answer-failure'

describe('why the AI stopped answering', () => {
  it.each([
    [
      "API Error: Request rejected (429) · This request would exceed your account's rate limit.",
      'answerLimit'
    ],
    ["You've hit your usage limit. Upgrade to Pro or try again at 3:00 PM.", 'answerLimit'],
    ['Free usage limit reached. Please try again later.', 'answerLimit'],
    ['Not logged in · Please run /login', 'answerSignIn'],
    ['API Error: 403 Your organization does not have access to Claude Code.', 'answerNoPlan'],
    ['API Error: 529 Overloaded', 'answerBusy'],
    ['API Error: Unable to connect to API (ECONNRESET)', 'answerOffline'],
    ['Cannot connect to API: ECONNREFUSED: Unable to connect.', 'answerOffline'],
    // What OpenCode 1.x tells of a 401, a 403, a 429 and a 500: the reason, never the number.
    ['Internal error: Unauthorized: {"error":{"message":"no"}}', 'answerSignIn'],
    ['Internal error: Forbidden: {"error":{"type":"FreeTierError"}}', 'answerNoPlan'],
    ['Internal error: Too Many Requests: {"error":{"message":"no"}}', 'answerLimit'],
    ['Internal error: Internal Server Error: {"error":{"message":"no"}}', 'answerBusy'],
    ['Internal error: Bad Gateway', 'answerBusy'],
    ['Prompt is too long', 'answerTooLong'],
    ['Something nobody has seen before', 'answerFailed']
  ])('reads %s', (words, failure) => {
    expect(answerFailure(undefined, words)).toBe(failure)
  })

  it('trusts what the host already knows over the words', () => {
    expect(answerFailure('usageLimitReached', 'Come back later')).toBe('answerLimit')
    expect(answerFailure('notSignedIn', 'Connection closed')).toBe('answerSignIn')
  })

  it.each(['historyInOtherAccount', 'savedConversationMissing', 'historyTooLarge'] as const)(
    '%s offers a new conversation, not another try',
    (kind) => {
      expect(needsNewChat(answerFailure(kind, 'exited'))).toBe(true)
    }
  )
})
