// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedListState, CopiedResult, ListedCopy } from '../../../../shared/poe2/copied-item'
import { useLastCopied } from '../copied-item/last-copied'
import { useOwnPieces } from '../live/own-pieces-store'
import { CopiedListOver } from './CopiedList'
import { useCopiedList } from './copied-list-store'

let root: Root
let place: HTMLElement
const undoWear = vi.fn(async () => ({}))

const BETTER: CopiedResult = {
  answer: 'better',
  of: null,
  alone: null,
  why: null,
  place: { slot: 'Ring 1', out: 'Old Band', skill: null },
  against: 'mine',
  wornUnknown: null,
  needs: [],
  reasons: [],
  moreWorse: 0,
  also: null,
  rewardsMayCover: false,
  endPenalty: false,
  withRunes: [],
  unsure: false,
  again: [],
  unread: null,
  missed: [],
  sale: null,
  search: null
}
const item = (
  name: string,
  rank: number | null,
  group: ListedCopy['group'],
  result: Partial<CopiedResult> = {}
): ListedCopy => ({
  id: name,
  head: { name, base: 'Gold Ring', kind: 'ring', rarity: 'rare', unusable: false },
  text: name,
  missed: [],
  rank,
  group,
  damage: rank === null ? null : 0.1,
  toughness: null,
  place: { slot: 'Ring 1', out: 'Old Band', skill: null },
  reasons: [],
  toughnessBy: [],
  lacks: [],
  result: { ...BETTER, ...result }
})
const show = (items: readonly ListedCopy[], more: Partial<CopiedListState> = {}): void =>
  act(() => useCopiedList.setState({ list: { items, waiting: 0, why: null, ...more } }))
const button = (words: string): HTMLButtonElement | undefined =>
  [...place.querySelectorAll('button')].find(({ textContent }) => textContent?.includes(words))
const press = (words: string): void => act(() => button(words)!.click())

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const quiet = vi.fn(async () => {})
  Object.assign(window, {
    api: {
      poe2CopiedList: { watch: quiet, drop: quiet, restart: quiet },
      poe2Live: { undoWear }
    }
  })
  useOwnPieces.setState({ worn: null, waiting: null })
  useLastCopied.setState({ card: null, build: null })
  useCopiedList.setState({ isOpen: true })
  place = document.body.appendChild(document.createElement('div'))
  root = createRoot(place)
  act(() => root.render(<CopiedListOver />))
})
afterEach(() => {
  act(() => root.unmount())
  place.remove()
})

it('goes on offering to undo what was put on from an open line', () => {
  show([item('Best', 1, 'gives'), item('Second', 2, 'gives')])
  press('Second')
  const last = { slot: 'Ring 1', text: 'Second' } as const
  act(() => useOwnPieces.setState({ worn: { card: 'Second', slot: 'Ring 1' }, last }))
  expect(button('Desfazer')).toBeDefined()
  // Measured with it on, it has no place in the order.
  show([item('Best', 1, 'gives'), item('Second', null, 'worn', { answer: 'same' })])
  expect(button('Desfazer')).toBeDefined()
  press('Desfazer')
  // Only what this line put on, whatever was copied since.
  expect(undoWear).toHaveBeenCalledWith(null, last)
})

it('does not take the second of two equal rings for a wrong place', () => {
  const twin = item('Twin', null, 'worn', { answer: 'same' })
  const kept = { is: 'kept', slot: 'Ring 2', instead: [], already: false, character: null } as const
  const last = { id: 'Twin', head: twin.head, text: 'Twin', missed: [], result: twin.result }
  act(() => useOwnPieces.setState({ worn: { card: 'Twin', slot: 'Ring 2' } }))
  act(() => useLastCopied.setState({ card: { ...last, kept }, build: null }))
  show([item('Best', 1, 'gives'), twin])
  expect(button('Era o Anel 1')).toBeDefined()
  act(() => useLastCopied.setState({ card: { ...last, kept: { ...kept, equal: ['Ring 1'] } } }))
  expect(button('Era o Anel 1')).toBeUndefined()
  expect(place.textContent).toContain('Guardada em: Anel 2')
  expect(button('Desfazer')).toBeDefined()
})

it('never says that none improves while one could not be judged', () => {
  const weak = item('Weak', 1, 'nothing', { answer: 'not-better' })
  show([weak, item('Unknown', null, 'cannot-tell', { answer: 'cannot-tell', why: 'not-counted' })])
  expect(place.textContent).not.toContain('Nenhum destes melhora')
  show([weak, item('Mine', null, 'worn', { answer: 'same' })])
  expect(place.textContent).toContain('Nenhum destes melhora')
  // All of it is known: there is no doubt to speak of.
  show([item('Mine', null, 'worn', { answer: 'same' })])
  expect(place.textContent).toContain('Nenhum destes melhora')
})

it('asks who plays, and not for more items, when the copied ones wait for that', () => {
  show([], { why: 'which-build' })
  expect(place.textContent).not.toContain('Copie os itens do seu baú')
})

it('still closes with Escape after the focused button went away', () => {
  show([item('Best', 1, 'gives'), item('Second', 2, 'gives')])
  const drop = place.querySelector<HTMLButtonElement>('li .cl-drop')!
  drop.focus()
  show([item('Best', 1, 'gives')])
  act(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    )
  })
  expect(useCopiedList.getState().isOpen).toBe(false)
})

it('says which attribute would be short, of the best one and of an open line', () => {
  const needs = [{ is: 'lack', what: 'str', missing: 20 }] as const
  show([item('Best', 1, 'takes', { answer: 'trade-off', needs })])
  expect(place.textContent).toContain('Faltam 20 de Força')
  show([item('Other', 1, 'gives'), item('Second', 2, 'takes', { answer: 'trade-off', needs })])
  expect(place.textContent).not.toContain('Faltam 20')
  press('Second')
  expect(place.textContent).toContain('Faltam 20 de Força')
})

it('warns, as its card does, of what the numbers leave out', () => {
  show([item('Odd unique', 1, 'gives', { unsure: true })])
  expect(place.textContent).toContain('faz algo que a conta não mede')
  show([item('Best', 1, 'gives')])
  expect(place.textContent).not.toContain('faz algo que a conta não mede')
})
