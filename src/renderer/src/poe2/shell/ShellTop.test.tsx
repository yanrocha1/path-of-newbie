// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { VersionState } from '../../../../shared/poe2/app-version'
import { useVersion } from '../app-version/version-store'
import { useSettingsPlace } from '../settings/settings-place'
import { NewVersionSign } from './ShellTop'

afterEach(cleanup)

const told: VersionState = {
  on: true,
  offer: { version: '0.4.3', notes: { pt: [], en: [] }, size: 1, canCheck: true, canGet: true },
  notice: false,
  opened: false,
  update: { kind: 'idle' }
}
const say = (state: VersionState): void => act(() => useVersion.setState({ state }))
const sign = (): HTMLElement | null => screen.queryByTitle('Saiu a versão 0.4.3')

it('keeps a sign of a new version even with its notice behind others, or closed', () => {
  render(<NewVersionSign />)
  expect(sign()).toBeNull()
  say(told)
  act(() => sign()!.click())
  expect(useSettingsPlace.getState()).toMatchObject({ page: 'about' })
  say({ ...told, on: false })
  expect(sign()).toBeNull()
  say({ ...told, offer: null })
  expect(sign()).toBeNull()
})
