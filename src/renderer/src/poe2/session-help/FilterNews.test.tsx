// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { NO_SESSION_HELP, type FilterState } from '../../../../shared/poe2/session-help'
import { pt } from '../i18n/pt'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { FilterNews } from './FilterNews'
import { useSessionHelp } from './session-help-store'

const MADE = { level: 12, slots: [], knowsBuild: true } as const
const stopped = (filter: Partial<FilterState>): HTMLElement | null => {
  usePoe2Preferences.setState({ language: 'pt' })
  useSessionHelp.setState({
    state: { ...NO_SESSION_HELP, filter: { ...NO_SESSION_HELP.filter, on: true, ...filter } },
    seenTrouble: null
  })
  render(<FilterNews />)
  return screen.queryByRole('region', { name: pt.filterStopped })
}

afterEach(cleanup)

it('does not tell who never opened the game here that the filter stopped', () => {
  expect(stopped({ trouble: 'no-folder', folder: 'missing' })).toBeNull()
})

it('tells it when the folder goes away after the filter was there, and of any other trouble', () => {
  expect(stopped({ trouble: 'no-folder', folder: 'missing', made: MADE })).toBeTruthy()
  cleanup()
  expect(stopped({ trouble: 'taken', folder: 'found' })).toBeTruthy()
})
