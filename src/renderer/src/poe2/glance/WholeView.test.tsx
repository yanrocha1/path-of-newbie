// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { textsIn } from '../i18n/texts'
import { WholeView } from './WholeView'

const { t } = textsIn('pt')
const act = vi.fn(async () => {})
const card = copiedCard({ answer: 'alone', place: null, needs: [], reasons: [] })
const line = { key: 'life', says: ['+80 de Vida'], value: 80, min: 80, counted: true }

beforeEach(() => {
  act.mockClear()
  Object.assign(globalThis, { poe2Glance: { look: async () => null, act } })
  const view = {
    language: 'pt',
    whole: {
      at: { x: 10, y: 10, width: 960, height: 700 },
      shortcut: 'F9',
      card,
      lines: [line],
      unsought: null
    }
  } as unknown as GlanceView
  render(<WholeView {...view} />)
})
afterEach(cleanup)

const press = (on: Element, off = on): void => {
  fireEvent.pointerDown(on)
  fireEvent.pointerUp(off)
}

it('closes on a press beside it and on Esc, and not on one inside', () => {
  const inside = screen.getByRole('textbox', { name: /^Mínimo/ })
  const beside = document.querySelector('.whole-view')!
  press(inside)
  // Letters of a field, marked with the mouse until out of it.
  press(inside, beside)
  expect(act).not.toHaveBeenCalled()
  press(beside)
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(act.mock.calls).toEqual([[{ name: 'hide' }], [{ name: 'hide' }]])
})

it('only says what was pressed: the search and nothing to the game', () => {
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('checkbox'))
  expect(act).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: t('adjustSearch') }))
  expect(act.mock.calls).toEqual([
    [{ name: 'whole-search', id: card.id, choice: [{ key: 'life', min: 80 }] }]
  ])
})
