// What the app says above the field, before any message, with one and with many. Measured in
// tests/poe2-room/room-to-read.spec.ts.
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from './ChatPanel.fixture'

const EMPTY = { kind: 'new' } as const
const ONE = { character: null } as const
export const itemBefore = scene({ language: 'pt', selection: EMPTY, above: 'item' })
export const itemBeforeEnglish = scene({ language: 'en', selection: EMPTY, above: 'item' })
export const itemOne = scene({ language: 'pt', ...ONE, above: 'item' })
export const itemOneEnglish = scene({ language: 'en', ...ONE, above: 'item' })
export const itemMany = scene({ language: 'pt', above: 'item' })
export const itemManyEnglish = scene({ language: 'en', above: 'item' })
export const noticeBefore = scene({ language: 'pt', selection: EMPTY, above: 'notice' })
export const noticeOne = scene({ language: 'pt', ...ONE, above: 'notice' })
export const noticeMany = scene({ language: 'pt', above: 'notice' })
export const noticeManyEnglish = scene({ language: 'en', above: 'notice' })
export const bothBefore = scene({ language: 'pt', selection: EMPTY, above: 'both' })
export const bothMany = scene({ language: 'pt', above: 'both' })
export const bothManyEnglish = scene({ language: 'en', above: 'both' })
