// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LastValue } from '../../../../shared/poe2/copied-item'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { copiedCard, copiedWorth } from '../copied-item/copied-item.fixture'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
import { LastValues } from './LastValues'
import { useLastValues } from './last-values-store'
import { sayAge } from './value-age'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const searchAgain = vi.fn(async () => {})
const value = (name: string, league = CURRENT_TRADE_LEAGUE, isWhole = true): LastValue => {
  const { result, price: _none, ...card } = copiedCard({})
  const at = Date.now() - 2 * HOUR
  return {
    at,
    league,
    card: {
      ...card,
      id: name,
      head: { ...card.head, name },
      worth: { ...copiedWorth, at, league },
      result: isWhole ? result : null
    }
  }
}
const siteOn = (asksSite: boolean): void =>
  useCopiedItem.setState({ state: { on: true, broken: false, asksSite, card: null } })
const show = (values: readonly LastValue[]): void => {
  useLastValues.setState({ values, again: null })
  render(
    <DialogProvider>
      <LastValues />
    </DialogProvider>
  )
}
const rows = (): (string | null)[] =>
  screen.getAllByTitle(/^Ver o resultado/).map((row) => row.title)
const openValue = (name: string): HTMLElement => {
  fireEvent.click(screen.getByTitle(`Ver o resultado: ${name}`))
  return screen.getByRole('dialog')
}

beforeEach(() => {
  usePoe2Preferences.setState({ language: 'pt' })
  Reflect.set(window, 'api', { poe2LastValues: { searchAgain } })
  searchAgain.mockClear()
  siteOn(true)
})
afterEach(cleanup)

it('says how long ago, and makes up nothing when the clock of the PC was changed', () => {
  const now = Date.parse('2030-01-02T12:00:00Z')
  const ages = [0, 5 * MINUTE, 2 * HOUR, 49 * HOUR, -30_000, -2 * HOUR]
  const pt = ages.map((ago) => sayAge(now - ago, textsIn('pt'), now))
  expect(pt).toEqual(['agora', 'há 5 min.', 'há 2 h', 'há 2 dias', 'agora', 'sem data certa'])
  expect(sayAge(now + 2 * HOUR, textsIn('en'), now)).toBe('no sure date')
})

it('shows three of this league, and those of another only when all are asked for', () => {
  show([value('Old', 'Pretend League'), ...['A', 'B', 'C', 'D'].map((name) => value(name))])
  expect(rows()).toEqual(['A', 'B', 'C'].map((name) => `Ver o resultado: ${name}`))
  fireEvent.click(screen.getByRole('button', { name: 'Ver todos (5)' }))
  expect(rows()).toHaveLength(5)
  const other = screen.getByRole('group', { name: 'Liga Pretend League' })
  expect(within(other).getAllByRole('button')).toHaveLength(1)
})

it('opens the answer it had, of when it is, and looks again only when pressed', () => {
  show([value('Mine')])
  const dialog = openValue('Mine')
  expect(dialog.textContent).toMatch(/Visto há 2 h.*Mine.*0,7 a 1,1 Exalted.*Vale usar/)
  expect(dialog.textContent).not.toContain('Sem preço')
  expect(searchAgain).not.toHaveBeenCalled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Buscar outra vez' }))
  expect(searchAgain).toHaveBeenCalledExactlyOnceWith('Mine')
  const again = { id: 'Mine', busy: false, worth: null }
  act(() => useLastValues.setState({ again }))
  expect(dialog.textContent).toMatch(/não deu para ver agora.*0,7 a 1,1 Exalted/)
  act(() => useLastValues.setState({ values: [], again: null }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it.each([
  ['the site is turned off', CURRENT_TRADE_LEAGUE, false],
  ['it is of another league', 'Pretend League', true]
])('has no button to look again when %s', (_name, league, isOn) => {
  siteOn(isOn)
  show([value('Mine', league)])
  if (league !== CURRENT_TRADE_LEAGUE) {
    fireEvent.click(screen.getByRole('button', { name: 'Ver todos (1)' }))
  }
  expect(within(openValue('Mine')).queryByRole('button', { name: 'Buscar outra vez' })).toBeNull()
})

it('never waits for an answer that was not kept', () => {
  show([value('Mine', CURRENT_TRADE_LEAGUE, false)])
  const dialog = openValue('Mine')
  expect(dialog.textContent).toContain('0,7 a 1,1 Exalted')
  expect(dialog.textContent).not.toContain('Vendo este item')
})
