// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import type { PlanNews, PlanState } from '../../../../shared/poe2/plan'
import type { SwapCard } from '../../../../shared/poe2/swap'
import type * as CurrentBuild from '../build/current-build'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { SwapOffer } from '../swap/SwapOffer'
import { useSwapTargets } from '../swap/swap-store'
import { usePlans } from './plan-store'

// The build itself is not here: a saved step only has to come back.
vi.mock('../build/current-build', async (original) => ({
  ...(await original<typeof CurrentBuild>()),
  changingBuild: (work: () => Promise<object>) => work()
}))

const BLOCK = 'I will look.\n```poe2-swap\n{"kind":"plan"}\n```'
const ID = 'local:session/answer-1'
const NUMBERS = { life: 100, shield: 0, damage: 50, fire: 0, cold: 0, lightning: 0, chaos: 0 }
const step = (name: string, more: Partial<SwapCard> = {}): SwapCard => ({
  kind: 'step',
  slot: null,
  skill: null,
  out: [{ kind: 'support', name: 'Old', skill: 'Contagion' }],
  in: [{ kind: 'support', name, skill: 'Contagion' }],
  before: NUMBERS,
  after: { ...NUMBERS, damage: 60 },
  damage: { of: 'total', skill: '', from: 'player', countsSwap: true },
  manaCost: 0,
  worse: [],
  unread: [],
  lacks: {},
  places: ['gem:contagion', 'item:ring1'],
  points: null,
  ...more
})
const ready = (taken: number, more: Partial<PlanState & { status: 'ready' }> = {}): PlanState => ({
  status: 'ready',
  steps: [
    step('First', { feel: [{ sign: 'speed', by: -0.084 }], gainIsSmall: true }),
    step('Second')
  ],
  taken,
  place: 'here',
  canUndo: taken > 0,
  hidden: 0,
  build: 'mine',
  ...more
})

let root: Root
let state: PlanState
let tell: (news: PlanNews) => void
const calls: unknown[][] = []
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  calls.length = 0
  state = { status: 'none' }
  const decided = (taken: number) => {
    state = ready(taken)
    return { state, refused: null, build: 'mine' }
  }
  Object.assign(window, {
    api: {
      poe2Plan: {
        get: async (id: string) => (calls.push(['get', id]), state),
        start: async (request: unknown) => {
          calls.push(['start', request])
          state = { status: 'working', stage: 'searching', since: Date.now() - 65_000 }
          return state
        },
        cancel: async () => (state = { status: 'stopped', reason: 'cancelled' }),
        accept: async (id: string, at: number) => (calls.push(['accept', id, at]), decided(at)),
        undo: async (id: string, at: number) => (calls.push(['undo', id, at]), decided(at - 1)),
        onChanged: (callback: typeof tell) => {
          tell = callback
          return () => undefined
        }
      }
    }
  })
  usePoe2Preferences.setState({ language: 'en', character: 'build' })
  useBuild.setState({ told: { key: 'mine' } as never })
  usePlans.setState({}, true)
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

let lit: readonly string[] = []
function Lit(): null {
  lit = useSwapTargets(ID)
  return null
}
const show = (props: { latest?: boolean; writtenAt?: number | null } = {}): Promise<void> =>
  act(async () => {
    root.render(
      <NativeChatViewTabContext
        value={{ tabId: 'tab', worktreeId: 'w', conversation: 'local:session' }}
      >
        <SwapOffer
          answerId="answer-1"
          words={BLOCK}
          latest={props.latest ?? true}
          stopped={false}
          writtenAt={props.writtenAt === undefined ? Date.now() : props.writtenAt}
        />
        <Lit />
      </NativeChatViewTabContext>
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const text = (): string => document.body.textContent ?? ''
const press = (name: string): Promise<void> =>
  act(async () => {
    const found = [...document.querySelectorAll('button')].find(({ textContent }) =>
      textContent?.includes(name)
    )
    if (!found) {
      throw new Error(`no button ${name} in: ${text()}`)
    }
    found.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

it('searches by itself for an answer that has just come, and can be cancelled', async () => {
  await show()
  expect(calls).toEqual([
    ['get', ID],
    ['start', { id: ID, wanted: { kind: 'plan', goal: 'both', anoint: false } }]
  ])
  expect(text()).toContain('1:05')
  await press('Cancel')
  expect(text()).toContain('Search cancelled')
  await press('Look for a plan')
  expect(calls.at(-1)?.[0]).toBe('start')
})

it('never begins minutes of work for an older answer', async () => {
  await show({ writtenAt: Date.now() - 3_600_000 })
  expect(calls.map(([name]) => name)).toEqual(['get'])
  await press('Look for a plan')
  expect(calls.at(-1)?.[0]).toBe('start')
})

it('shows one step at a time, lights only its places, and undoes the last', async () => {
  await show()
  await act(async () => tell({ id: 'another', state: ready(1) }))
  expect(text()).not.toContain('Step 1 of 2')
  await act(async () => tell({ id: ID, state: ready(0) }))
  expect(text()).toContain('Step 1 of 2')
  expect(text()).toContain('First')
  expect(text()).not.toContain('Second')
  expect(text()).toContain(
    'This step gives little. It may change how you play: the main skill gets 8% slower'
  )
  expect(text()).not.toContain('nothing the app measures gets worse')
  expect(lit).toEqual(['gem:contagion', 'item:ring1'])
  await press('Accept step 1')
  expect(calls.at(-1)).toEqual(['accept', ID, 1])
  expect(text()).toContain('Step 2 of 2')
  expect(text()).toContain('Second')
  expect(text()).toContain('nothing the app measures gets worse')
  await press('Accept step 2')
  expect(text()).toContain('Plan complete')
  expect(lit).toEqual([])
  await press('Undo step 2')
  expect(calls.at(-1)).toEqual(['undo', ID, 2])
  expect(text()).toContain('Step 2 of 2')
})

it.each([
  ['newer-first', 'another swap after this plan'],
  ['other-build', 'for another build']
] as const)('offers nothing while the build is %s', async (place, words) => {
  state = ready(1, { place })
  await show()
  expect(text()).toContain(words)
  expect(document.querySelectorAll('.swap-buttons button')).toHaveLength(0)
  expect(lit).toEqual([])
})

it('says which weapon set a point is for, and asks for no spare point then', async () => {
  const points = { spent: 1, back: 0, attributes: 0, attribute: null, node: 7 }
  const inSet = { set: 1, points: [{ kind: 'point', name: 'Sharp Aim' }] } as const
  state = ready(0, { steps: [step('First', { points, onlyInSet: inSet })] })
  await show()
  expect(text()).toContain('Only for weapon set 1: Sharp Aim.')
  expect(text()).not.toContain('to spare')
})

it('says that a skill stops freezing with the new support', async () => {
  const feel = [{ sign: 'no-freeze-shock-ignite', by: null }] as const
  state = ready(0, { steps: [step('First', { feel })] })
  await show()
  expect(text()).toContain('no longer freezes, shocks or ignites. Do you still want it?')
})

it('asks for the spare point when it counts for both sets', async () => {
  const points = { spent: 1, back: 0, attributes: 0, attribute: null, node: 7 }
  state = ready(0, { steps: [step('First', { points, onlyInSet: null })] })
  await show()
  expect(text()).toContain('You need 1 point to spare.')
  expect(text()).not.toContain('Only for weapon set')
})

it('tells the mana cost of the skill with the new support, and never that it stays when unknown', async () => {
  state = ready(0, { steps: [step('First', { manaCosts: [{ skill: 'Essence Drain', by: 0.3 }] })] })
  await show()
  expect(text()).toMatch(/Mana cost of Essence Drain\+30%.*Nothing else the app measures changes/)
  act(() => root.unmount())
  root = createRoot(document.body.firstElementChild!)
  usePlans.setState({}, true)
  state = ready(0, {
    steps: [step('First', { manaCosts: [{ skill: 'Essence Drain', by: null }] })]
  })
  await show()
  expect(document.querySelector('.swap-rest summary')?.textContent).toBe(
    'Nothing else the app measures changes'
  )
  expect(document.querySelector('.swap-rest')?.textContent).toMatch(
    /Mana cost of Essence Drainnot reported/
  )
})
