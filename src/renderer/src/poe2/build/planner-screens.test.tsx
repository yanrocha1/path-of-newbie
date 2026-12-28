// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { BuildScreen } from '../screens/BuildScreen'
import { Resistances } from '../screens/Resistances'
import { Vitals } from '../screens/Vitals'
import { stageKey, useCalculated } from './calculated'
import { importDroppedBuild, useBuild } from './current-build'

const SELECTION = { itemSetId: '1', skillSetId: '1', treeIndex: 1, weaponSet: 1 } as const
const LACKING = { value: -60, overCap: 0, max: 75 }
const GEM = { name: 'Contagion', level: 17, quality: 0, enabled: true, isSupport: false }

function showBuild(kind: 'planner' | 'code'): void {
  const none = { points: 0, gems: 0, items: 0 }
  const plan = {
    points: [],
    starts: [],
    notes: [],
    unknown: none,
    leftOut: none,
    apart: 0,
    attributesUnsaid: 0
  }
  const build = {
    source: { kind, importedAt: 'invented', fileName: 'Invented.build', plan },
    character: { className: 'Witch', ascendancy: 'Lich', level: 98 },
    sets: {
      items: [{ id: '1', title: 'Level 1-100', slots: {} }],
      trees: [{ index: 1, title: 'Level 1-100', nodes: [] }],
      skills: [
        {
          id: '1',
          title: 'Level 1-100',
          groups: [{ index: 1, enabled: true, activeGems: [GEM], supportGems: [], gems: [GEM] }]
        }
      ],
      configs: [],
      activeItemSetId: '1',
      activeSkillSetId: '1',
      activeTreeIndex: 1,
      activeConfigSetId: '1'
    }
  }
  const stats = {
    phase: { level: 98 },
    resources: { life: 1300, spirit: 0, spiritUnreserved: 0 },
    attributes: {},
    resistances: { fire: LACKING, cold: LACKING, lightning: LACKING, chaos: LACKING },
    defences: { totalEhp: 812 },
    offence: { combinedDps: 1800, skills: [] }
  }
  usePoe2Preferences.setState({ language: 'en', character: 'build', build: 'mine' })
  useBuild.setState({ build, told: { key: 'mine' }, selection: SELECTION } as never)
  useCalculated.setState({ of: stageKey('mine', SELECTION), stats, working: false } as never)
}

function shown(screen: React.JSX.Element): string {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const unanswered = (): Promise<never> => new Promise(() => {})
  Object.assign(window, {
    api: { poe2Engine: { checkUp: unanswered }, poe2ToGame: { look: unanswered } }
  })
  const place = document.createElement('div')
  const root = createRoot(place)
  act(() => root.render(screen))
  act(() => place.querySelector<HTMLElement>('.numbers-more')?.click())
  const text = place.textContent ?? ''
  act(() => root.unmount())
  return text
}

const numbers = (): string =>
  shown(
    <>
      <Vitals />
      <Resistances />
    </>
  )

afterEach(() => {
  vi.unstubAllGlobals()
  usePoe2Preferences.setState({ character: 'none', build: '' })
  useBuild.setState({ build: null, told: null, selection: null, error: null })
  useCalculated.setState({ of: null, stats: null })
})

it('leaves out what a planner file cannot tell, and says why once', () => {
  showBuild('planner')
  const text = numbers()
  expect(text).not.toMatch(/-60|812/)
  expect(text).not.toMatch(/Not given|Resistances|Effective life|Fire/)
  const screen = shown(<BuildScreen onSetup={() => {}} />)
  expect(screen.match(/Your level and your items are missing/g)).toHaveLength(1)
  // The level the numbers were estimated for is the only one it may say.
  const [before, after] = screen.split('Finished build at level 98')
  expect(before + after!).not.toMatch(/17|98/)
})

it('shows any other build as before', () => {
  showBuild('code')
  const text = numbers()
  expect(text.match(/-60%/g)).toHaveLength(4)
  expect(text).toContain('812')
  expect(text).not.toMatch(/Not given|Finished build/)
})

it.each([
  ['Invented.build.lnk', 10, 'bad-file'],
  ['Invented.build', 2 * 1024 * 1024 + 1, 'too-large']
])('does not even read %s of %i bytes', async (name, size, code) => {
  const text = vi.fn(async () => '')
  expect(await importDroppedBuild({ name, size, text } as unknown as File)).toBe(false)
  expect(useBuild.getState().error).toBe(code)
  expect(text).not.toHaveBeenCalled()
})
