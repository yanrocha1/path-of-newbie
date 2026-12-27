// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { POE2_ALLOWED_PRELOAD_API } from '../../../../shared/poe2/preload-allowlist'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { madeUpStats } from '../screens/made-up-builds'
import { useAskedGains, useGemGains } from './gem-gains'

const SELECTION = { itemSetId: '1', weaponSet: 1, skillSetId: '1', treeIndex: 1 } as const
const numbers = () => madeUpStats({ activeSpec: 1, activeItemSet: 1, activeSkillSet: 1 }, 0)
const calculated = (stats: object | null): void =>
  useCalculated.setState({ of: stageKey('mine', SELECTION), stats: stats as never })

let root: Root
let answer: (result: object) => void
const gemGains = vi.fn(() => new Promise<object>((resolve) => (answer = resolve)))
const stopGemGains = vi.fn(async () => undefined)
function Probe(): null {
  useAskedGains()
  return null
}
const open = () => act(async () => root.render(<Probe />))
const leave = () => act(async () => root.render(null))
const comes = () =>
  act(async () => answer({ status: 'calculated', values: [{ skill: 'Arc', gain: 0.1 }] }))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  useGemGains.setState({ came: null, shown: null })
  Object.assign(window, { api: { poe2Engine: { gemGains, stopGemGains } } })
  usePoe2Preferences.setState({ character: 'build' })
  useBuild.setState({ told: { key: 'mine' }, selection: SELECTION } as never)
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('asks nothing while the window may not, and nothing goes wrong', async () => {
  expect(POE2_ALLOWED_PRELOAD_API.poe2Engine).not.toContain('gemGains')
  Object.assign(window, { api: { poe2Engine: {} } })
  const failed = vi.spyOn(console, 'error')
  calculated(numbers())
  await open()
  await leave()
  expect(failed).not.toHaveBeenCalled()
  expect(useGemGains.getState().came).toBeNull()
})

it('stops when the person leaves the gems, and asks again when they come back', async () => {
  calculated(numbers())
  await open()
  await leave()
  expect(stopGemGains).toHaveBeenCalledTimes(1)
  await open()
  expect(gemGains).toHaveBeenCalledTimes(2)
  await comes()
  await leave()
  await open()
  expect(stopGemGains).toHaveBeenCalledTimes(1)
  expect(gemGains).toHaveBeenCalledTimes(2)
})

it('keeps nothing that came after the stage changed', async () => {
  calculated(numbers())
  await open()
  await act(async () => calculated(null))
  await comes()
  expect(useGemGains.getState().came).toBeNull()
})
