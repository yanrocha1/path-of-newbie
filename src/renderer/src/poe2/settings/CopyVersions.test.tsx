// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2WindowsChange } from '../../../../shared/poe2/windows/windows-state'
import { textsIn } from '../i18n/texts'
import { DialogProvider } from '../shell/dialog'
import { noWindows } from '../windows/pretend-windows.fixture-data'
import { useWindows } from '../windows/windows-store'
import { WholeSetting } from './WholeSetting'

const { t } = textsIn('pt')
const change = vi.fn(async (_change: Poe2WindowsChange) => noWindows)

beforeEach(() => {
  change.mockClear()
  Object.assign(window, { api: { poe2Windows: { change } } })
  useWindows.setState({ state: noWindows })
  render(
    <DialogProvider>
      <WholeSetting />
    </DialogProvider>
  )
})
afterEach(cleanup)

const NAMES = [t('wholeCard'), t('wholeColumn'), t('wholeWhole')]

it('begins with the simple one, and a press on a version chooses it', () => {
  const options = screen.getAllByRole<HTMLInputElement>('radio')
  expect(options.map((one) => one.getAttribute('aria-label'))).toEqual(NAMES)
  expect(options.map(({ checked }) => checked)).toEqual([true, false, false])
  fireEvent.click(options[1]!)
  expect(change.mock.calls).toEqual([[{ name: 'copyOpens', value: 'column' }]])
})

it('shows a version large without choosing it, until the person says so', () => {
  fireEvent.click(screen.getByRole('button', { name: `${t('wholeSeeLarge')}: ${t('wholeWhole')}` }))
  expect(change).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: t('wholeUse') }))
  expect(change.mock.calls).toEqual([[{ name: 'copyOpens', value: 'whole' }]])
})

it('draws each version with nothing in it to press or to reach with the keyboard', () => {
  const drawings = [...document.querySelectorAll('.version-preview')]
  expect(drawings).toHaveLength(3)
  expect(drawings.every((one) => one.closest('[inert]') && one.closest('[aria-hidden]'))).toBe(true)
  expect(document.querySelectorAll('.over-item')).toHaveLength(1)
  expect(document.querySelectorAll('.whole-item[data-form="column"]')).toHaveLength(1)
  expect(document.querySelectorAll('.whole-item[data-form="whole"]')).toHaveLength(1)
})
