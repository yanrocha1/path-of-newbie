// @vitest-environment happy-dom
import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { textsIn } from '../i18n/texts'
import { pretendThings } from '../ready-to-play/pretend-things.test-support'
import { TradeSiteSetting } from './TradeSiteSetting'

it('turned off without being kept, no press there asks to turn it on', async () => {
  const { t } = textsIn('pt')
  const { value } = pretendThings()
  const keeps = value.getMockImplementation()!
  vi.spyOn(console, 'error').mockImplementation(() => {})
  value.mockImplementation(async (on) => {
    await keeps(on)
    throw new Error('full')
  })
  render(<TradeSiteSetting />)
  const press = (role: string, name?: string): Promise<void> =>
    act(async () => screen.getByRole(role, name ? { name } : {}).click())
  await press('switch')
  expect(screen.getByRole('alert').textContent).toBe(t('toldPriceOffFailed'))
  expect(screen.queryByText(t('toldPriceOffHere'))).toBeNull()
  await press('switch')
  value.mockImplementation(keeps)
  await press('button', t('updateAgain'))
  expect(value.mock.calls).toEqual([[false], [false], [false]])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText(t('toldPriceOffHere'))).toBeTruthy()
  expect(useCopiedItem.getState().state?.asksSite).toBe(false)
})
