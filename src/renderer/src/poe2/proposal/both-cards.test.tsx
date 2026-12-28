// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MessageRow } from '@/components/native-chat/messages/rows/NativeChatMessageRow'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { projectStructuredItemToNativeChat } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { useAtlasData } from '../atlas/atlas-data'
import { useCampaign } from '../atlas/campaign'
import { useBuild } from '../build/current-build'
import { CompanionSurface } from '../chat/companion-surface'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { SwapOffer } from '../swap/SwapOffer'
import { useSwaps } from '../swap/swap-store'
import { StoppedAnswersProvider } from '../chat/stopped-answers-context'
import { AtlasOffer } from './AtlasOffer'
import { useAtlasCards } from './atlas-proposal'

const SWAP = '```poe2-swap\n{"kind":"point","add":"Made Up Point"}\n```'
const STEPS =
  '```poe2-atlas\n{"tree":1,"title":"Secret Boss","steps":[{"point":101,"reason":"Secret Place"}]}\n```'

let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.assign(window, {
    api: {
      poe2Swap: {
        refused: async () => undefined,
        check: async () => ({ status: 'refused', reason: 'unknown-point', name: 'X' })
      }
    }
  })
  usePoe2Preferences.setState({ language: 'en', character: 'build', spoilers: false })
  useBuild.setState({ loaded: true })
  useAtlasData.setState({ atlas: madeUpAtlas(), pointsRead: true })
  useCampaign.setState({ answer: 'done' })
  useSwaps.setState({}, true)
  useAtlasCards.setState({}, true)
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

async function show(text: string): Promise<{ swap: string; atlas: string; words: string }> {
  const item: AgentJournalRenderItem = {
    itemId: 'answer:1',
    sequence: 1,
    revision: 1,
    observedAt: 1,
    body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] }
  }
  const message = projectStructuredItemToNativeChat(item)!
  await act(async () => {
    root.render(
      <TooltipProvider>
        <NativeChatViewTabContext
          value={{ tabId: 'tab', worktreeId: 'w', conversation: 'local:session' }}
        >
          <CompanionSurface value={{ SwapOffer, AtlasOffer } as never}>
            <StoppedAnswersProvider items={[item]}>
              <MessageRow
                message={message}
                activeTurnIsWorking={false}
                trailingRun={false}
                expandSignal={false}
                onScrollMessageToTop={() => {}}
              />
            </StoppedAnswersProvider>
          </CompanionSurface>
        </NativeChatViewTabContext>
      </TooltipProvider>
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  const at = (selector: string): string => document.querySelector(selector)?.textContent ?? ''
  return {
    swap: at('.poe2-swap:not([data-offer])'),
    atlas: at('[data-offer=atlas]'),
    words: document.body.textContent ?? ''
  }
}

it.each([
  ['the swap first', `${SWAP}\n\n${STEPS}`],
  ['the Atlas first', `${STEPS}\n\n${SWAP}`]
])('gives a swap and Atlas steps of one answer a card each, with %s', async (_name, blocks) => {
  const { swap, atlas, words } = await show(`Try these.\n\n${blocks}`)
  expect(swap).toContain('This swap could not be made')
  expect(atlas).toContain('Test Point 1-1')
  expect(words).toContain('Try these.')
  expect(words).not.toMatch(/poe2-|"tree"|"kind"|Secret/)
})

it('says so in the card of the one that was cut, and keeps the other', async () => {
  const { swap, atlas, words } = await show(`Try these.\n\n${SWAP}\n\n${STEPS.slice(0, 60)}`)
  expect(swap).toContain('This swap could not be made')
  expect(atlas).toContain('Nothing changed')
  expect(words).not.toMatch(/poe2-|"tree"|"kind"|Secret/)
  const cut = await show(`Try these.\n\n${STEPS}\n\n${SWAP.slice(0, 40)}`)
  expect(cut.swap).toContain('This swap could not be made')
  expect(cut.words).not.toMatch(/poe2-|"tree"|"kind"|Made Up/)
})
