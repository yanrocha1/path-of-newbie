// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { useBring } from '../bring/bring-state'
import { closeBring } from '../bring/bring-store'
import { useKeptBuilds } from '../build/kept-builds'
import { textsIn } from '../i18n/texts'
import { updatePreferences } from '../preferences/preferences-store'
import { MyBuildsScreen } from './MyBuildsScreen'

const { t } = textsIn('pt')

beforeEach(() => {
  cleanup()
  closeBring()
  window.api = { fs: { writeFile: async () => {} }, app: {} } as never
  useKeptBuilds.setState({ kept: [] })
  updatePreferences({ language: 'pt', setupDone: true, character: 'none', nickname: '' })
})

it('without a build has one thing to press, which asks for the link of the guide', () => {
  render(<MyBuildsScreen />)
  const [button, ...others] = screen.getAllByRole('button')
  expect(others).toHaveLength(0)
  expect(button?.textContent).toBe(t('pasteGuide'))
  act(() => button?.click())
  expect(useBring.getState()).toMatchObject({ open: true, wait: 'link' })
})
