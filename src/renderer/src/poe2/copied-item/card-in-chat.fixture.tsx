// The card of the copied item, opened in the conversation. Measured in tests/poe2-room/card-in-chat.spec.ts.
// Every item and price here is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { inApp, type Story } from '../playing/pretend-app.fixture-data'
import { ADJUSTED, BARE, HELMET, LINES, RING, SELL, UNIQUE } from './card-forms.fixture-data'

const opened = (card: CopiedItemCard, more: Partial<Story> = {}) =>
  inApp({
    tab: 'build',
    chatting: true,
    isNew: true,
    card,
    lines: LINES,
    click: '.copied-row',
    ...more
  })

export const ring = opened(RING)
export const adjusted = opened(ADJUSTED)
export const adjustedLarge = opened(ADJUSTED, { textSize: 'larger' })
export const adjustedEnglish = opened(ADJUSTED, { language: 'en' })
export const lines = opened(RING, { walk: ['Ajustar a busca'] })
export const linesLarge = opened(RING, { walk: ['Ajustar a busca'], textSize: 'larger' })
export const defence = opened(HELMET)
export const defenceEnglish = opened(HELMET, { language: 'en' })
export const noValue = opened(BARE)
export const sell = opened(SELL)
export const unique = opened(UNIQUE)
export const uniqueEnglish = opened(UNIQUE, { language: 'en' })
