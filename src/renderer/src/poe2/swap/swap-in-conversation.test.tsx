// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MessageRow } from '@/components/native-chat/messages/rows/NativeChatMessageRow'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { projectStructuredItemToNativeChat } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import type { SwapCard, SwapRefusal, SwapRequest } from '../../../../shared/poe2/swap'
import { useBuild } from '../build/current-build'
import { closeBring } from '../bring/bring-store'
import { useBring } from '../bring/bring-state'
import { CompanionSurface } from '../chat/companion-surface'
import { newQuestion, writeNewQuestion } from '../chat/new-question'
import { useOwnPieces } from '../live/own-pieces-store'
import { useLive } from '../playing/live-character'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { SwapOffer } from './SwapOffer'
import { useSwaps } from './swap-store'
import { REFUSAL_TEXT } from './swap-words'

const ITEM =
  'Item Class: Rings\nRarity: Rare\nPretend Loop\nSapphire Ring\n--------\n+35 to maximum Life'
const AI_ITEM = 'Rarity: Unique\nMade Up By The AI\nSapphire Ring\n+999 to maximum Life'
const BLOCK = '```poe2-swap\n{"kind":"item","slot":"ring1"}\n```'

const said = (
  itemId: string,
  sequence: number,
  role: 'user' | 'assistant',
  text: string
): AgentJournalRenderItem => ({
  itemId,
  sequence,
  revision: 1,
  observedAt: sequence,
  body: { kind: 'message', role, blocks: [{ type: 'text', text }] }
})
const ANSWER = said('answer:1', 3, 'assistant', `Try it.\n\n${AI_ITEM}\n\n${BLOCK}`)
const JOURNAL = [
  said('user:1', 1, 'user', `is this good?\n${ITEM}`),
  said('answer:0', 2, 'assistant', AI_ITEM),
  ANSWER,
  said('user:2', 4, 'user', AI_ITEM)
]

let root: Root
let asked: SwapRequest[]
let told: string[][]
beforeEach(() => {
  told = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  asked = []
  Object.assign(window, {
    api: {
      runtime: {
        call: async ({ method }: { method: string }) => ({
          ok: true,
          result: method === 'agentSession.history' ? { ok: true, page: { items: JOURNAL } } : {}
        })
      },
      poe2Swap: {
        refused: async (...why: string[]) => void told.push(why),
        check: async (request: SwapRequest) => {
          asked.push(request)
          return {
            status: 'refused',
            reason: request.calculate ? 'wrong-place' : 'not-kept'
          }
        }
      }
    }
  })
  usePoe2Preferences.setState({ language: 'en', character: 'build' })
  useSwaps.setState({}, true)
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

const show = (working: boolean): Promise<void> =>
  act(async () => {
    root.render(
      <TooltipProvider>
        <NativeChatViewTabContext
          value={{ tabId: 'tab', worktreeId: 'w', conversation: 'local:session' }}
        >
          <CompanionSurface value={{ SwapOffer } as never}>
            <MessageRow
              message={projectStructuredItemToNativeChat(ANSWER)!}
              activeTurnIsWorking={working}
              trailingRun={working}
              expandSignal={false}
              onScrollMessageToTop={() => {}}
            />
          </CompanionSurface>
        </NativeChatViewTabContext>
      </TooltipProvider>
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

it('waits for the whole answer, then measures the item the person pasted before it', async () => {
  await show(true)
  expect(asked).toEqual([])
  expect(document.body.textContent).not.toContain('poe2-swap')

  await show(false)
  await vi.waitFor(() => expect(asked).toHaveLength(2))
  expect(asked[1]).toMatchObject({
    suggestion: { kind: 'item', slot: 'ring1' },
    itemText: ITEM,
    calculate: true
  })
  expect(document.body.textContent).toContain('This swap could not be made')
  expect(document.body.textContent).not.toContain('poe2-swap')
})

it('shows no card against the build for a place whose piece the person wears is known', async () => {
  const before = useOwnPieces.getState()
  const worn = [{ slot: 'Ring 1', text: ITEM }]
  useOwnPieces.setState({ pieces: { ...before.pieces, worn } as never })
  await show(false)
  expect(asked.some(({ calculate }) => calculate)).toBe(false)
  expect(document.body.textContent).toContain('Try it.')
  expect(document.querySelector('.poe2-swap')).toBeNull()
  expect(told.map(([, why]) => why)).toEqual(['worn-known'])
  act(() => useOwnPieces.setState(before, true))
})

const REFUSALS = Object.keys(REFUSAL_TEXT) as SwapRefusal[]

it.each(
  (['pt', 'en'] as const).flatMap((language) =>
    REFUSALS.map((reason) => [language, reason] as const)
  )
)(
  'in %s, a swap refused for %s has a way out and is not called a suggestion',
  async (language, reason) => {
    usePoe2Preferences.setState({ language })
    const check = vi.fn(async () => ({ status: 'refused', reason, name: 'Stone Skin' }) as const)
    window.api.poe2Swap.check = check
    await show(false)
    const buttons = (): HTMLButtonElement[] => [
      ...document.querySelectorAll<HTMLButtonElement>('.poe2-swap button')
    ]
    await vi.waitFor(() => expect(buttons()).toHaveLength(1))
    expect(document.querySelector('.poe2-swap header')?.textContent).toBe(
      language === 'pt' ? 'Não deu para fazer esta troca' : 'This swap could not be made'
    )
    const place = useShellPlace.getState()
    const asks = check.mock.calls.length
    writeNewQuestion('')
    await act(async () => buttons()[0]?.click())
    const wrote = newQuestion() !== ''
    const went = useBring.getState().open
    expect([wrote, went, check.mock.calls.length > asks].filter(Boolean)).toHaveLength(1)
    act(closeBring)
    useShellPlace.setState(place, true)
  }
)

const NUMBERS = { life: 1, shield: 0, damage: 1, fire: 0, cold: 0, lightning: 0, chaos: 0 }
const card = (level: SwapCard['level']): SwapCard => ({
  kind: 'item',
  slot: 'ring1',
  skill: null,
  out: [],
  in: [{ name: 'Pretend Loop' }],
  before: NUMBERS,
  after: NUMBERS,
  damage: { of: 'total', skill: '', from: 'player', countsSwap: true },
  manaCost: null,
  unread: [],
  lacks: {},
  level,
  points: null
})
const answerWith = (level: SwapCard['level']): void => {
  window.api.poe2Swap.check = async () => ({ status: 'ready', card: card(level), build: 'mine' })
}
const onScreen = (key: string): void => act(() => useBuild.setState({ told: { key } as never }))
const button = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll('button')].find(({ textContent }) => textContent === name)

it('lights the piece only while the build of the card is on the screen', async () => {
  answerWith(null)
  onScreen('mine')
  await show(false)
  await vi.waitFor(() => expect(button('See in the build')).toBeDefined())
  onScreen('another')
  expect(button('See in the build')).toBeUndefined()
  onScreen('mine')
  expect(button('See in the build')).toBeDefined()
})

it.each([
  [
    { asks: 95, has: 80 },
    null,
    'Pretend Loop needs level 95, and the build is at 80. The app does not know your level.'
  ],
  [{ asks: 95, has: 80 }, 40, 'Pretend Loop needs level 95, and your character is level 40.'],
  [{ asks: 39, has: 21 }, 40, null],
  [{ asks: null, has: 80 }, null, 'Could not check the level Pretend Loop needs.'],
  [{ asks: 80, has: 80 }, null, null]
])(
  'warns of the level %o for one of level %s, who may still accept',
  async (level, own, warning) => {
    const game = { level: own, taken: null, source: 'game-log', at: null } as const
    useLive.setState({ game: own === null ? null : game })
    answerWith(level)
    await show(false)
    await vi.waitFor(() => expect(button('Accept')?.disabled).toBe(false))
    const { textContent } = document.body
    if (warning) {
      expect(textContent).toContain(warning)
    } else {
      expect(textContent).not.toMatch(/needs/)
    }
  }
)

it('shows what gets worse, explains effective life, and is silent on chaos when it does nothing', async () => {
  const costly: SwapCard = {
    ...card(null),
    worse: [
      { what: 'moveSpeed', minion: false, skill: null, before: 1.3, after: 1.1 },
      { what: 'area', minion: false, skill: 'Contagion', before: 1.2, after: 1 }
    ],
    effectiveLife: { before: 8000, after: 7500 },
    chaosImmune: true
  }
  window.api.poe2Swap.check = async () => ({ status: 'ready', card: costly, build: 'mine' })
  await show(false)
  await vi.waitFor(() => expect(button('Accept')).toBeDefined())
  const text = document.querySelector('.poe2-swap')?.textContent ?? ''
  expect(text).toMatch(/Movement speed.*130%.*110%.*Area of Contagion.*120%.*100%/)
  expect(text).toMatch(/Effective life.*8,000.*7,500.*−500.*how much damage you take/)
  expect(text).not.toMatch(/chaos/i)
})

it('writes a small loss with a decimal, and leaves out one kept that would read the same', async () => {
  const regen = { minion: false, skill: null } as const
  const kept: SwapCard = {
    ...card(null),
    worse: [
      { ...regen, what: 'manaRegen', before: 37.4, after: 36.9 },
      { ...regen, what: 'lifeRegen', before: 4.04, after: 3.99 }
    ]
  }
  window.api.poe2Swap.check = async () => ({ status: 'ready', card: kept, build: 'mine' })
  await show(false)
  await vi.waitFor(() => expect(button('Accept')).toBeDefined())
  const list = document.querySelector('.swap-worse')
  expect(list?.querySelectorAll('.swap-row')).toHaveLength(1)
  expect(list?.textContent).toMatch(/37\.4\/s.*36\.9\/s/)
})

it('says before the numbers that the skill stops freezing, and never that nothing gets worse', async () => {
  const feel = [{ sign: 'no-freeze-shock-ignite', by: null }] as const
  const focus: SwapCard = { ...card(null), worse: [], feel }
  window.api.poe2Swap.check = async () => ({ status: 'ready', card: focus, build: 'mine' })
  await show(false)
  await vi.waitFor(() => expect(button('Accept')).toBeDefined())
  const text = document.querySelector('.poe2-swap')?.textContent ?? ''
  expect(text).toMatch(
    /It may change how you play: .* no longer freezes, shocks or ignites.*Damage/
  )
  expect(text).not.toContain('gets worse')
})

it('shows only what changes, and leaves the rest one click away', async () => {
  const same = card(null)
  const calm: SwapCard = {
    ...same,
    before: { ...same.after, fire: 40 },
    after: { ...same.after, fire: 30 },
    effectiveLife: { before: 8000, after: 8000 },
    manaCost: 0,
    worse: []
  }
  window.api.poe2Swap.check = async () => ({ status: 'ready', card: calm, build: 'mine' })
  await show(false)
  await vi.waitFor(() => expect(button('Accept')).toBeDefined())
  const rest = document.querySelector('.swap-rest')
  expect(rest?.querySelector('summary')?.textContent).toBe('Nothing else the app measures changes')
  expect(rest?.hasAttribute('open')).toBe(false)
  const hidden = rest?.textContent ?? ''
  const inSight = (document.querySelector('.swap-numbers')?.textContent ?? '').replace(hidden, '')
  expect(inSight).toMatch(/Damage.*Effective life.*8,000.*Fire.*40%.*30%/)
  expect(inSight).not.toMatch(/Energy shield|Cold|Lightning|Chaos|Mana/)
  expect(hidden).toMatch(/Energy shield.*Cold.*Lightning.*Chaos.*Mana/)
})

it.each([
  [undefined, null],
  [null, 'Could not check whether the swap makes anything else worse.'],
  [[], 'nothing the app measures gets worse']
] as const)('with %o measured as worse, says %s', async (worse, says) => {
  window.api.poe2Swap.check = async () => ({
    status: 'ready',
    card: { ...card(null), worse },
    build: 'mine'
  })
  await show(false)
  await vi.waitFor(() => expect(button('Accept')).toBeDefined())
  const { textContent } = document.body
  expect(textContent).toMatch(/Chaos/)
  if (says) {
    expect(textContent).toContain(says)
  } else {
    expect(textContent).not.toMatch(/worse/)
  }
})

it.each([
  ['en', true, /short of: 25 Strength\.By the numbers.*short of: 5 Dexterity, 12 Spirit\. But/],
  ['en', false, /short of: 25 Strength, 5 Dexterity, 12 Spirit\./],
  [
    'pt',
    true,
    /Vai faltar na build para usar: 25 de Força\.Pela conta.*5 de Destreza, 12 de Spirit\. Mas/
  ],
  ['pt', false, /Vai faltar na build para usar: 25 de Força, 5 de Destreza, 12 de Spirit\./]
] as const)(
  'in %s, with the campaign rewards uncounted %s, says %s',
  async (language, maybe, says) => {
    usePoe2Preferences.setState({ language })
    window.api.poe2Swap.check = async () => ({
      status: 'ready',
      card: { ...card(null), lacks: { str: 25, dex: 5, spirit: 12 }, rewardsUncounted: maybe },
      build: 'mine'
    })
    await show(false)
    await vi.waitFor(() => expect(document.querySelector('.swap-buttons')).not.toBeNull())
    const { textContent } = document.body
    expect(textContent).toMatch(says)
    if (!maybe) {
      expect(textContent).not.toMatch(/campaign|campanha/)
    }
  }
)

it.each([
  ['en', /short of: 128 Spirit\. The build file may leave out the campaign rewards\./],
  [
    'pt',
    /faltar na build para usar: 128 de Spirit\. O arquivo da build pode não contar as recompensas/
  ]
] as const)(
  'in %s, still says what no reward could cover, with the caveat',
  async (language, says) => {
    usePoe2Preferences.setState({ language })
    window.api.poe2Swap.check = async () => ({
      status: 'ready',
      card: { ...card(null), lacks: { spirit: 128 }, rewardsUncounted: true },
      build: 'mine'
    })
    await show(false)
    await vi.waitFor(() => expect(document.querySelector('.swap-buttons')).not.toBeNull())
    expect(document.body.textContent).toMatch(says)
  }
)
