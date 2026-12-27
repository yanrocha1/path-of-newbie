import { beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemState } from '../../../../shared/poe2/copied-item'
import { turnCopiedItem, useCopiedItem } from './copied-item-store'

const state = (on: boolean): CopiedItemState => ({ on, broken: false, card: null })
const setOn = vi.fn<(on: boolean) => Promise<CopiedItemState>>()
const get = vi.fn<() => Promise<CopiedItemState>>()
const shown = (): boolean | undefined => useCopiedItem.getState().state?.on

beforeEach(() => {
  vi.stubGlobal('window', { api: { poe2CopiedItem: { setOn, get } } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useCopiedItem.setState({ state: state(false) })
})

it('moves the switch at once, and an older answer never moves it back', async () => {
  const answers: ((state: CopiedItemState) => void)[] = []
  setOn.mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
  const first = turnCopiedItem(true)
  expect(shown()).toBe(true)
  const second = turnCopiedItem(false)
  expect(shown()).toBe(false)
  answers[0](state(true))
  await first
  expect(shown()).toBe(false)
  answers[1](state(false))
  expect(await second).toBe(true)
  expect(shown()).toBe(false)
})

it('goes back to what main says when the last press fails', async () => {
  setOn.mockRejectedValue(new Error('disk'))
  get.mockResolvedValue(state(false))
  expect(await turnCopiedItem(true)).toBe(false)
  expect(shown()).toBe(false)
})
