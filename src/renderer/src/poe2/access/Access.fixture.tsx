// The shield, what the AI asks, the notices and Settings.
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { scene } from '../chat/ChatPanel.fixture'

const GUIDE = 'Segui este guia, o que acha? https://example.com/guia-da-bruxa'

export const shield = scene({ language: 'pt', access: { mode: 'ask' } })
export const shieldEnglish = scene({ language: 'en', access: { mode: 'ask' } })
export const shieldFree = scene({ language: 'pt', access: { mode: 'ask', free: true } })
export const newChat = scene({ language: 'pt', selection: { kind: 'new' }, access: {} })
export const asksRun = scene({ language: 'pt', access: { asks: 'run' } })
export const asksErase = scene({ language: 'pt', access: { asks: 'runErase' } })
export const asksEraseEnglish = scene({ language: 'en', access: { asks: 'runErase' } })
export const asksUnknown = scene({ language: 'pt', access: { asks: 'runUnknown' } })
export const asksUnknownEnglish = scene({ language: 'en', access: { asks: 'runUnknown' } })
export const asksRunElsewhere = scene({ language: 'pt', access: { asks: 'runElsewhere' } })
export const asksRunEnglish = scene({ language: 'en', access: { asks: 'run' } })
export const asksEdit = scene({ language: 'pt', access: { asks: 'edit' } })
export const asksRead = scene({ language: 'pt', access: { asks: 'read' } })
export const answered = scene({ language: 'pt', access: { answered: true } })
export const outside = scene({
  language: 'pt',
  access: { mode: 'full-access', told: true, guide: GUIDE }
})
export const settings = scene({ language: 'pt', access: { settings: true } })
export const settingsEnglish = scene({ language: 'en', access: { settings: true } })
