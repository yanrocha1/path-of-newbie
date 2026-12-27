import { describe, expect, it } from 'vitest'
import {
  CHAT_LIST_WIDTH,
  chatListPlace,
  chatWidths,
  PANEL_MIN_WIDTH,
  TWO_SIDES_MIN_WIDTH
} from './chat-width'

describe('chatWidths', () => {
  it.each([TWO_SIDES_MIN_WIDTH, 1100, 1440, 1920, 3840])(
    'leaves room for both sides at %i px, whatever was saved',
    (windowWidth) => {
      for (const saved of [null, 1, 700, 99_999]) {
        const list = chatListPlace(true, windowWidth) === 'beside' ? CHAT_LIST_WIDTH : 0
        const { width, min } = chatWidths(saved, windowWidth, list)
        expect(width).toBeGreaterThanOrEqual(min)
        expect(windowWidth - list - width).toBeGreaterThanOrEqual(PANEL_MIN_WIDTH)
      }
    }
  )

  it.each([1093, 1440, 1536, 1707])(
    'opens the history over the conversation at %i px, and the tree loses nothing to it',
    (windowWidth) => {
      expect(chatListPlace(true, windowWidth)).toBe('over')
    }
  )

  it('keeps the history beside it on a wide window, or while the conversation has it all', () => {
    expect(chatListPlace(true, 1920)).toBe('beside')
    expect(1920 - CHAT_LIST_WIDTH - chatWidths(null, 1920, CHAT_LIST_WIDTH).width).toBeGreaterThan(
      1000
    )
    expect(chatListPlace(true, 1440, true)).toBe('beside')
  })

  it('keeps the width the person chose while it fits', () => {
    expect(chatWidths(700, 1920).width).toBe(700)
  })
})
