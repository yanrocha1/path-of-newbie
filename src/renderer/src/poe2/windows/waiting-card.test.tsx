// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { useAtlasData } from '../atlas/atlas-data'
import { useCampaign } from '../atlas/campaign'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasCards, type AtlasCard } from '../proposal/atlas-proposal'
import { useSwaps, type ShownSwap } from '../swap/swap-store'
import { useWaitingCard } from './waiting-card'

const swap = (status: string, name: string): ShownSwap =>
  ({ answer: { status, card: { in: [{ name }], out: [] } }, problem: null, busy: null }) as never
const steps: AtlasCard = {
  chat: 'local:one',
  at: 1,
  atlas: '',
  decision: 'pending',
  fitted: true,
  added: [],
  passed: []
}
const waiting = (sessionId: string | null = 'one'): string | null =>
  renderHook(() => useWaitingCard(sessionId)).result.current

beforeEach(() => {
  usePoe2Preferences.setState({ language: 'en' })
  useAtlasData.setState({ atlas: madeUpAtlas(), pointsRead: true })
  useCampaign.setState({ answer: 'done' })
  useSwaps.setState({}, true)
  useAtlasCards.setState({}, true)
})
afterEach(cleanup)

it('names the last swap of the conversation while it waits for an answer', () => {
  useSwaps.setState({ 'local:one/a': swap('ready', 'Old'), 'local:one/b': swap('ready', 'New') })
  expect(waiting()).toBe('Decide on the proposed swap: New')
  expect(waiting('another')).toBeNull()
  expect(waiting(null)).toBeNull()
  useSwaps.setState({ 'local:one/b': swap('accepted', 'New') })
  expect(waiting()).toBeNull()
})

it('tells of the Atlas steps that wait, only where the Atlas shows', () => {
  useAtlasCards.setState({ a: steps })
  expect(waiting()).toBe('Decide on the Atlas steps the AI suggested')
  useAtlasCards.setState({ b: { ...steps, at: 2, decision: 'undone' } })
  expect(waiting()).toBeNull()
  useAtlasCards.setState({ a: steps }, true)
  useCampaign.setState({ answer: 'not-yet' })
  expect(waiting()).toBeNull()
})
