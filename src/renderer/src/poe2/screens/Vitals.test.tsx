// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { engineSelection } from '../../../../shared/poe2/build/phases'
import { calculate, forgetCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { textsIn } from '../i18n/texts'
import { PRETEND_BUILD, pretendStats } from '../playing/pretend-build.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Vitals } from './Vitals'

const { t } = textsIn('pt')
const selectPhase = vi.fn()

beforeEach(() => {
  selectPhase.mockReset()
  Object.assign(window, { api: { poe2Engine: { selectPhase } } })
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  useBuild.setState({
    build: PRETEND_BUILD,
    selection: savedSelection(PRETEND_BUILD),
    told: { key: 'mine' } as never,
    loaded: true
  })
})
afterEach(() => {
  cleanup()
  forgetCalculated()
})

const failWith = (reason: string): Promise<void> => {
  selectPhase.mockResolvedValueOnce({ status: 'not-calculated', phaseKey: '', reason })
  return act(() => calculate('mine', PRETEND_BUILD, savedSelection(PRETEND_BUILD)))
}

it('says that the PC is short of memory, and tries again when asked', async () => {
  render(<Vitals />)
  await failWith('low-memory')
  expect(screen.getByText(t('swapLowMemory'))).toBeTruthy()
  selectPhase.mockResolvedValueOnce({ status: 'not-calculated', phaseKey: '', reason: 'timeout' })
  await act(async () => screen.getByRole('button', { name: t('winTryAgain') }).click())
  expect(selectPhase).toHaveBeenCalledTimes(2)
  expect(screen.queryByText(t('swapLowMemory'))).toBeNull()
})

it('does not blame the memory for anything else', async () => {
  render(<Vitals />)
  await failWith('engine-error')
  expect(screen.queryByText(t('swapLowMemory'))).toBeNull()
})

it('says that it does not know the damage when the engine tells none', async () => {
  const stats = pretendStats(engineSelection(PRETEND_BUILD, savedSelection(PRETEND_BUILD)))
  const offence = { ...stats.offence, fullDps: 0, combinedDps: 0, totalDps: 0 }
  render(<Vitals />)
  selectPhase.mockResolvedValueOnce({
    status: 'calculated',
    phaseKey: '',
    fromCache: false,
    stats: { ...stats, offence }
  })
  await act(() => calculate('mine', PRETEND_BUILD, savedSelection(PRETEND_BUILD)))
  expect(document.querySelector('[data-gesture="damage"]')?.textContent).toContain(t('notInformed'))
})

it('says of which skill the damage is, or that it adds up several', async () => {
  const stats = pretendStats(engineSelection(PRETEND_BUILD, savedSelection(PRETEND_BUILD)))
  const shown = async (offence: object): Promise<string | null | undefined> => {
    selectPhase.mockResolvedValueOnce({
      status: 'calculated',
      phaseKey: '',
      fromCache: false,
      stats: { ...stats, offence: { ...stats.offence, ...offence } }
    })
    forgetCalculated()
    await act(() => calculate('mine', PRETEND_BUILD, savedSelection(PRETEND_BUILD)))
    return document.querySelector('[data-gesture="damage"] em')?.textContent
  }
  render(<Vitals />)
  expect(await shown({ fullDps: 0, combinedDps: 92 })).toBe('Essence Drain')
  expect(await shown({ fullDps: 1830 })).toBe(t('numbersTotal'))
})
