import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { engineSelection } from '../../../../shared/poe2/build/phases'
import type { Poe2PhaseCalculationResult } from '../../../../shared/poe2/engine/engine-ipc'
import { PRETEND_BUILD, pretendStats } from '../playing/pretend-build.fixture-data'
import { calculate, forgetCalculated, useCalculated } from './calculated'

const selection = savedSelection(PRETEND_BUILD)
const stats = pretendStats(engineSelection(PRETEND_BUILD, selection))
const answers: ((result: Poe2PhaseCalculationResult) => void)[] = []
const calculated = { status: 'calculated', phaseKey: '', fromCache: false, stats } as const

beforeEach(() => {
  vi.useFakeTimers()
  answers.length = 0
  const selectPhase = () => new Promise((done) => answers.push(done))
  vi.stubGlobal('window', { api: { poe2Engine: { selectPhase } } })
})
afterEach(() => {
  forgetCalculated()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('stops waiting for an engine that does not answer, and takes the answer if it comes', async () => {
  const asked = calculate('mine', PRETEND_BUILD, selection)
  await vi.advanceTimersByTimeAsync(45_000)
  expect(useCalculated.getState()).toMatchObject({ working: false, isFailed: true, stats: null })
  answers[0]!(calculated)
  await asked
  expect(useCalculated.getState()).toMatchObject({ working: false, isFailed: false, stats })
})

it('keeps the last numbers of the same build while it works, and of no other', async () => {
  const first = calculate('mine', PRETEND_BUILD, selection)
  answers[0]!(calculated)
  await first
  void calculate('mine', PRETEND_BUILD, selection)
  expect(useCalculated.getState()).toMatchObject({ working: true, stats: null, last: { stats } })
  void calculate('other', PRETEND_BUILD, selection)
  expect(useCalculated.getState()).toMatchObject({ working: true, last: null })
})
