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
import { changeAtlas, treeProgress } from '../atlas/atlas-progress'
import { pretendPointsFile } from '../atlas/pretend-points-file.test-support'
import { useCampaign } from '../atlas/campaign'
import { useBuild } from '../build/current-build'
import { CompanionSurface } from '../chat/companion-surface'
import { StoppedAnswersProvider } from '../chat/stopped-answers-context'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { AtlasOffer } from './AtlasOffer'
import { readAtlasCards, useAtlasCards } from './atlas-proposal'

const steps = (point: number): string =>
  `Try this.\n\n\`\`\`poe2-atlas\n{"tree":1,"title":"Secret Boss","steps":[{"point":${point},"reason":"Secret Place"}]}\n\`\`\``

const said = (
  itemId: string,
  sequence: number,
  text: string,
  role: 'assistant' | 'system' = 'assistant'
): AgentJournalRenderItem => ({
  itemId,
  sequence,
  revision: 1,
  observedAt: sequence,
  body:
    role === 'system'
      ? { kind: 'status', text }
      : { kind: 'message', role, blocks: [{ type: 'text', text }] }
})
const FIRST = said('answer:1', 1, steps(101))
const TALK = said('answer:2', 2, 'Because it is close.')
const SECOND = said('answer:3', 3, steps(201))

let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  localStorage.clear()
  usePoe2Preferences.setState({ language: 'en', character: 'none', spoilers: false })
  useBuild.setState({ build: null, loaded: true })
  useAtlasData.setState({ atlas: madeUpAtlas() })
  pretendPointsFile()
  useCampaign.setState({ answer: 'done' })
  useAtlasCards.setState({}, true)
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

/** `rows` are the ones on the screen: the others are scrolled away. */
function show(
  items: readonly AgentJournalRenderItem[],
  rows = items,
  conversation = 'local:one'
): void {
  act(() =>
    root.render(
      <TooltipProvider>
        <NativeChatViewTabContext value={{ tabId: 'tab', worktreeId: 'w', conversation }}>
          <CompanionSurface value={{ AtlasOffer } as never}>
            <StoppedAnswersProvider items={items}>
              {rows.map((item) => (
                <div key={item.itemId} id={item.itemId}>
                  <MessageRow
                    message={projectStructuredItemToNativeChat(item)!}
                    expandSignal={false}
                    onScrollMessageToTop={() => {}}
                  />
                </div>
              ))}
            </StoppedAnswersProvider>
          </CompanionSurface>
        </NativeChatViewTabContext>
      </TooltipProvider>
    )
  )
}
const at = ({ itemId }: AgentJournalRenderItem): string =>
  document.getElementById(itemId)?.textContent ?? ''
const buttons = ({ itemId }: AgentJournalRenderItem): HTMLButtonElement[] => [
  ...(document
    .getElementById(itemId)
    ?.querySelectorAll<HTMLButtonElement>('.swap-buttons button') ?? [])
]
const press = (item: AgentJournalRenderItem, name: string): void =>
  act(() =>
    buttons(item)
      .find(({ textContent }) => textContent === name)
      ?.click()
  )
const route = (): number[] =>
  treeProgress('main').plan?.parts.flatMap((part) => part.steps.map(({ point }) => point)) ?? []

it('decides in the newest card, also after more talk, and an older one says what happened', () => {
  show([FIRST, TALK])
  expect(at(FIRST)).toContain('Test Point 1-1')
  press(FIRST, 'Accept')
  expect(route()).toEqual([101])
  expect(at(FIRST)).toContain('Added at the end of your route.')

  show([FIRST, TALK, SECOND])
  expect(buttons(FIRST)).toEqual([])
  expect(at(FIRST)).toContain('Test Point 1-1')
  expect(at(FIRST)).toContain('Added at the end of your route.')
  press(SECOND, 'No, thanks')
  expect(at(SECOND)).toContain('Left out.')
  expect(route()).toEqual([101])
})

it('says that an older card was left out, or not answered', () => {
  show([FIRST])
  show([FIRST, SECOND])
  expect(at(FIRST)).toContain('Ask the AI again')
  press(SECOND, 'No, thanks')
  show([FIRST, SECOND, said('answer:4', 4, steps(301))])
  expect(at(SECOND)).toContain('Left out.')
  expect(buttons(SECOND)).toEqual([])
})

it('keeps what was answered while scrolled away, in another conversation and after reopening', () => {
  show([FIRST])
  press(FIRST, 'Accept')
  show([FIRST], [])
  show([FIRST], [FIRST], 'local:another')
  expect(at(FIRST)).toContain('It is already in your route.')
  act(() => useAtlasCards.setState(readAtlasCards(), true))
  show([FIRST])
  expect(at(FIRST)).toContain('Added at the end of your route.')
  press(FIRST, 'Undo')
  expect(route()).toEqual([])
})

it('does not decide in an old page of the conversation shown alone', () => {
  show([FIRST, SECOND])
  show([FIRST])
  expect(buttons(FIRST)).toEqual([])
})

it('hides the names as soon as the spoilers are turned off, also in an accepted card', () => {
  act(() => usePoe2Preferences.setState({ spoilers: true }))
  show([FIRST])
  expect(at(FIRST)).toMatch(/Secret Boss.*Secret Place/)
  press(FIRST, 'Accept')
  expect(at(FIRST)).toMatch(/Secret Boss.*Secret Place/)
  act(() => usePoe2Preferences.setState({ spoilers: false }))
  expect(at(FIRST)).not.toContain('Secret')
  expect(at(FIRST)).toContain('Test Point 1-1')
})

it('says so when the steps no longer fit, and when the route changed after the yes', () => {
  show([FIRST])
  act(() => changeAtlas('main', { placed: [101] }))
  expect(at(FIRST)).toContain('no longer fit')
  expect(buttons(FIRST)).toEqual([])
  act(() => changeAtlas('main', { placed: [] }))
  press(FIRST, 'Accept')
  act(() => changeAtlas('main', { plan: null }))
  expect(at(FIRST)).toContain('the route changed later')
  expect(buttons(FIRST)).toEqual([])
})

it('waits for the saved build, and does not tell of the Atlas before the campaign is over', () => {
  useBuild.setState({ loaded: false })
  show([FIRST])
  expect(at(FIRST)).toMatch(/^Try this\./)
  expect(at(FIRST)).not.toMatch(/Atlas|Test Point|suggest/)
  expect(useAtlasCards.getState()).toEqual({})
  act(() => useBuild.setState({ loaded: true }))
  expect(at(FIRST)).toContain('Test Point 1-1')
  act(() => useCampaign.setState({ answer: 'not-yet' }))
  expect(at(FIRST)).not.toMatch(/Atlas|Test Point/)
})

it.each([
  ['en', 'The answer was stopped.'],
  ['pt', 'A resposta foi parada.']
] as const)('says in %s that the answer was stopped', (language, words) => {
  act(() => usePoe2Preferences.setState({ language }))
  const note = said('stop', 4, 'Cancellation requested.', 'system')
  show([TALK, note])
  expect(at(note)).toBe(words)
})
