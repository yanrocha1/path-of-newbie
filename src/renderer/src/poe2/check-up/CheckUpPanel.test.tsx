// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2CheckUp, Poe2CheckUpFinding } from '../../../../shared/poe2/engine'
import { useCampaign } from '../atlas/campaign'
import { useLive } from '../playing/live-character'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { newQuestion, writeNewQuestion } from '../chat/new-question'
import { useTip } from '../game-tip/tip-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { useCheckedClass } from './check-light'
import { useCheckList } from './check-list'
import { useAskedPoint } from './go-to-checked'
import { CheckUpPanel } from './CheckUpPanel'

const SELECTION = { itemSetId: '1', weaponSet: 1, skillSetId: '1', treeIndex: 1 } as const
const BUILD = {
  source: { kind: 'file', fileName: 'monge.xml', importedAt: 'today' },
  character: { className: 'Monk', ascendancy: 'Invoker', level: 60 },
  notes: {},
  sets: { items: [], trees: [], skills: [] }
}
const FINDINGS: readonly Poe2CheckUpFinding[] = [
  { basis: 'broken', kind: 'attribute', attribute: 'str', now: 61, need: 77 },
  { basis: 'missing', kind: 'resistance', element: 'fire', now: 40, cap: 75 },
  { basis: 'missing', kind: 'empty-slot', slot: 'Jewel 1' },
  { basis: 'advice', kind: 'mana', seconds: 4 },
  { basis: 'advice', kind: 'freeze' }
]

function Fire(): React.JSX.Element {
  return <i id="fire" className={useCheckedClass('stat:fire')} />
}

let root: Root
const show = async (
  findings: readonly Poe2CheckUpFinding[],
  level = 80,
  resistancePenalty = 60
): Promise<void> => {
  const campaign = resistancePenalty < 60 || level < 65
  const facts = { level, resistancePenalty, campaign, charms: { worn: 1, limit: 1 } }
  const values = { facts, findings } as unknown as Poe2CheckUp
  Object.assign(window, {
    api: { poe2Engine: { checkUp: async () => ({ status: 'calculated', phaseKey: '', values }) } }
  })
  await act(async () => {
    root.render(
      <>
        <CheckUpPanel />
        <Fire />
      </>
    )
  })
}
const button = (name: string | RegExp): HTMLButtonElement | undefined =>
  [...document.querySelectorAll('button')].find(({ textContent }) =>
    typeof name === 'string' ? textContent === name : name.test(textContent ?? '')
  )
const COLD_LOW = {
  basis: 'missing',
  kind: 'resistance',
  element: 'cold',
  now: 40,
  cap: 75
} as const
const noteTip = async (): Promise<string> => {
  const note = document.querySelector<HTMLElement>('.check-note [role=button]')
  await act(async () => note?.click())
  return JSON.stringify(useTip.getState().tip?.subject)
}
const press = (name: string | RegExp): Promise<void> => act(async () => button(name)?.click())

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  usePoe2Preferences.setState({ language: 'en', character: 'build' })
  useBuild.setState({ build: BUILD, told: { key: 'mine' }, selection: SELECTION } as never)
  useCalculated.setState({ of: stageKey('mine', SELECTION), stats: {} as never, working: false })
  useCampaign.setState({ answer: 'done' })
  useLive.setState({ game: null, byHand: {} })
  useCheckList.setState({ open: true })
  writeNewQuestion('')
  document.body.innerHTML = '<div class="poe2"></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('is one quiet line when nothing is missing', async () => {
  await show([])
  expect(document.body.textContent).toBe('Nothing missing in what the app checks.')
})

it('lights the number of the notice pressed, until it is pressed again', async () => {
  await show(FINDINGS)
  const fire = document.querySelector('#fire')!
  expect(fire.className).toBe('')
  await press(/Fire resistance of the build below/)
  expect(fire.className).toBe('lit checked')
  await press(/Fire resistance of the build below/)
  expect(fire.className).toBe('')
})

it('leaves the question in the box, after what was written, and sends nothing', async () => {
  writeNewQuestion('My own words')
  await show(FINDINGS)
  const ask = document.querySelector<HTMLButtonElement>('.check-ask')
  await act(async () => ask?.click())
  expect(newQuestion()).toBe(
    'My own words\n\nMy build needs 77 Strength and has 61. What is the simplest way to get there? The build file may leave out the campaign rewards.'
  )
  expect(useShellPlace.getState().chatting).toBe(true)
})

it.each([
  ['not-yet', 80, true],
  [null, 30, true],
  [null, 80, false],
  ['done', 30, false],
  [null, 62, true]
] as const)('with the campaign %s at level %i, speaks of it: %s', async (answer, level, says) => {
  useCampaign.setState({ answer })
  await show([], level)
  expect(document.body.textContent?.includes('leave out 60%')).toBe(says)
})

it.each([
  ['pt', 60, /descontam 60%, que é o que o jogo tira no fim/],
  ['pt', 10, /descontam 10%\. No jogo/],
  ['en', 60, /leave out 60%, which is what the game takes away by the end/],
  ['en', 10, /leave out 10%\. In the game/]
] as const)(
  'in %s, with a penalty of %i, says only what is true of it',
  async (language, n, says) => {
    usePoe2Preferences.setState({ language })
    useCampaign.setState({ answer: 'not-yet' })
    await show([], 80, n)
    expect(await noteTip()).toMatch(says)
  }
)

const STILL = /You are still in the campaign/
it.each([
  // The stage of the build is of the end, and the person is not there yet.
  [null, 40, 80, 'still'],
  [null, 59, 80, 'still'],
  [null, 60, 80, 'maybe'],
  [null, 69, 80, 'maybe'],
  // And the other way around.
  [null, 70, 30, 'over'],
  // The word of the person is above the level.
  ['done', 40, 30, 'over'],
  ['not-yet', 92, 80, 'still'],
  // Only the build tells: it is never said of the person.
  [null, null, 30, 'maybe'],
  [null, null, 80, 'over']
] as const)(
  'with the answer %s, someone of level %s with a stage of level %i: %s in the campaign',
  async (answer, own, stage, is) => {
    useCampaign.setState({ answer })
    const game = { level: own, taken: null, source: 'game-log', at: null } as const
    useLive.setState({ game: own === null ? null : game })
    await show([{ ...COLD_LOW }], stage)
    const { textContent } = document.body
    expect(textContent?.includes('leave out 60%')).toBe(is !== 'over')
    const ask = document.querySelector<HTMLButtonElement>('.check-ask')
    await act(async () => ask?.click())
    expect(newQuestion().includes('I am still in the campaign.')).toBe(is === 'still')
    if (is !== 'over') {
      expect(STILL.test(await noteTip())).toBe(is === 'still')
    }
  }
)

it('goes by the build again when the game shows a character of another one', async () => {
  useCampaign.setState({ answer: null })
  const game = { level: 40, taken: null, source: 'game-log', at: null, elsewhere: true } as const
  useLive.setState({ game })
  await show([], 80)
  expect(document.body.textContent).not.toContain('leave out')
})

it('knows from the tree of the build whether the rewards are in it', async () => {
  const fire: Poe2CheckUpFinding[] = [
    { basis: 'missing', kind: 'resistance', element: 'fire', now: 68, cap: 75 }
  ]
  await show(fire)
  expect(document.body.textContent).toContain('Check your resistances in the game')
  const trees = [{ nodes: [49123] }]
  const build = { ...BUILD, sets: { ...BUILD.sets, trees } }
  await act(async () => useBuild.setState({ build } as never))
  expect(document.body.textContent).toContain('Fire resistance of the build below its limit')
})

it.each([
  [10, 'Resistances of the build to raise little by little'],
  [60, 'Check your resistances in the game']
])('during the campaign, with a penalty of %i, says "%s"', async (penalty, says) => {
  useCampaign.setState({ answer: null })
  await show(
    [{ basis: 'missing', kind: 'resistance', element: 'fire', now: 20, cap: 75 }],
    25,
    penalty
  )
  expect(document.body.textContent).toContain(says)
})

it('says nothing of a stage whose numbers are not there', async () => {
  useCalculated.setState({ of: 'another', stats: {} as never, working: false })
  await show(FINDINGS)
  expect(document.body.textContent).toBe('')
})

const titles = (): readonly (string | null)[] =>
  [...document.querySelectorAll('.check-what b')].map(({ textContent }) => textContent)

it('opens with three steps, what does not work first, and the rest only when asked', async () => {
  // Out of order on purpose: the order is that of what stops the person first.
  await show([
    { basis: 'advice', kind: 'freeze' },
    { basis: 'advice', kind: 'mana', seconds: 4 },
    { basis: 'missing', kind: 'resistance', element: 'fire', now: 40, cap: 75 },
    { basis: 'missing', kind: 'empty-slot', slot: 'Jewel 123' },
    { basis: 'broken', kind: 'spirit', short: 250 }
  ])
  const first = titles()
  expect(first).toHaveLength(3)
  expect(first[0]).toContain('250')
  expect(first[1]).toBe('Fire resistance of the build below its limit')
  await press('See all (5)')
  expect(titles().slice(0, 3)).toEqual(first)
  expect(titles()).toHaveLength(5)
  await press('See only the first three')
  expect(titles()).toEqual(first)
  // The band says what the list is, and nothing says it again.
  expect(document.querySelector('.check-drawer :is(h2, h3, h4)')).toBeNull()
})

it('takes to the point of the tree with nothing in it', async () => {
  await show([{ basis: 'missing', kind: 'empty-slot', slot: 'Jewel 123' }])
  await press(/already spends the point/)
  expect(useAskedPoint.getState().id).toBe(123)
  expect(useShellPlace.getState().tab).toBe('tree')
  // Opened later by its own tab, the tree is where the person left it.
  act(() => useShellPlace.setState({ tab: 'build' }))
  expect(useAskedPoint.getState().id).toBeNull()
})

it('keeps lit what was pressed when the page scrolls another under a still mouse', async () => {
  await show(FINDINGS)
  await press(/Fire resistance of the build below/)
  const lit = (): string | undefined => document.querySelector('#fire')?.className
  expect(lit()).toBe('lit checked')
  const other = button(/61/)!
  const mouse = (type: string): Promise<boolean> =>
    act(async () =>
      other.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: 'mouse',
          relatedTarget: document.body
        })
      )
    )
  await mouse('pointerover')
  expect(lit()).toBe('lit checked')
  await mouse('pointermove')
  expect(lit()).toBe('')
})

it('keeps its place while the answer comes, and is whole at once when opened again', async () => {
  await show([])
  let answer = (_said: unknown): void => {}
  const checkUp = vi.fn(() => new Promise((resolve) => (answer = resolve)))
  const draw = (): void => root.render(<CheckUpPanel />)
  const words = (): string | null => document.body.textContent
  const band = 'What is missing'
  Object.assign(window, { api: { poe2Engine: { checkUp } } })
  useCheckList.setState({ open: false })
  useCalculated.setState({ stats: null, working: true })
  await act(async () => draw())
  expect(words()).toBe(`${band}calculating…`)
  await act(async () => useCalculated.setState({ stats: {} as never, working: false }))
  expect(words()).toBe(`${band}calculating…`)
  const facts = { level: 80, resistancePenalty: 60, campaign: false, charms: { worn: 1, limit: 1 } }
  await act(async () =>
    answer({ status: 'calculated', phaseKey: '', values: { facts, findings: FINDINGS } })
  )
  expect(words()).toContain(`5${band}`)
  act(() => root.unmount())
  root = createRoot(document.body.firstElementChild!)
  act(draw)
  expect(words()).toContain(`5${band}`)
  // Without an answer there is nothing to keep a place for.
  await act(async () => useCalculated.setState({ stats: {} as never }))
  await act(async () => answer({ status: 'not-calculated', reason: 'timeout' }))
  expect(words()).toBe('')
})
