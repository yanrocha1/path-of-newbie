// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { textsIn } from '../i18n/texts'
import { WholeView } from './WholeView'

const { t } = textsIn('pt')
const act = vi.fn(async () => {})
const card = copiedCard({ answer: 'alone', place: null, needs: [], reasons: [] })
const line = { key: 'life', says: ['+80 de Vida'], value: 80, min: 80, counted: true }

function show(form: 'whole' | 'column', max?: number): void {
  act.mockClear()
  Object.assign(globalThis, { poe2Glance: { look: async () => null, act } })
  const view = {
    language: 'pt',
    whole: {
      form,
      at: { x: 10, y: 10, width: 960, height: 700 },
      shortcut: 'F9',
      card,
      lines: [{ ...line, ...(max && { max }) }],
      unsought: null
    }
  } as unknown as GlanceView
  render(<WholeView {...view} />)
}
afterEach(cleanup)

const press = (on: Element, off = on): void => {
  fireEvent.pointerDown(on)
  fireEvent.pointerUp(off)
}

describe.each(['whole', 'column'] as const)('%s', (form) => {
  beforeEach(() => show(form))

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
})

it('has in the column each line in one row, and its most once it is opened', () => {
  show('column')
  const open = screen.getByRole('button', { name: t('adjustOpenLine', { name: '+80 de Vida' }) })
  expect(screen.getAllByRole('textbox')).toHaveLength(1)
  fireEvent.click(open)
  const most = screen.getByRole('textbox', { name: t('adjustMost') })
  fireEvent.change(most, { target: { value: '90' } })
  // It would be asked for out of sight.
  fireEvent.click(open)
  expect(screen.getByRole('textbox', { name: t('adjustMost') })).toBe(most)
  fireEvent.click(screen.getByRole('button', { name: t('adjustSearch') }))
  expect(act.mock.calls).toEqual([
    [{ name: 'whole-search', id: card.id, choice: [{ key: 'life', min: 80, max: 90 }] }]
  ])
})

it('pushes the column aside, and only the column', () => {
  show('column')
  const push = screen.getByRole('button', { name: t('wholePush') })
  fireEvent.keyDown(push, { key: 'ArrowRight' })
  fireEvent.keyDown(push, { key: 'ArrowRight' })
  expect(act.mock.calls).toEqual([[{ name: 'whole-push', x: 34 }], [{ name: 'whole-push', x: 58 }]])
  cleanup()
  show('whole')
  expect(screen.queryByRole('button', { name: t('wholePush') })).toBeNull()
})
