// A conversation on the person's own key: what it used and what the app asks before a change.
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { scene } from '../chat/ChatPanel.fixture'

export const spend = scene({ language: 'pt', access: { key: true } })
export const spendEnglish = scene({ language: 'en', access: { key: true } })
export const asksEdit = scene({ language: 'pt', access: { key: true, asks: 'edit' } })
