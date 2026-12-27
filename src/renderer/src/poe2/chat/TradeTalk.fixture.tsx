// The person asks the AI for a piece to buy.

// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from './ChatPanel.fixture'
import { tellTrade } from './trade-talk.fixture-data'

export const searching = scene({ language: 'pt', tells: tellTrade('searching') })
export const found = scene({ language: 'pt', tells: tellTrade('found') })
export const foundEnglish = scene({ language: 'en', tells: tellTrade('found') })
export const wait = scene({ language: 'pt', tells: tellTrade('wait') })
