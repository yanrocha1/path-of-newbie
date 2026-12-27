// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { afterFirstScreen, firstScreenIsUp } from './after-first-screen'

it('holds what nobody sees yet until the first screen, and never loses it nor runs it twice', async () => {
  const done: string[] = []
  afterFirstScreen(() => done.push('conversation'))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(done).toEqual([])

  firstScreenIsUp()
  // The screen comes first: not even in the same breath.
  expect(done).toEqual([])
  await vi.waitFor(() => expect(done).toEqual(['conversation']))

  firstScreenIsUp()
  afterFirstScreen(() => done.push('late'))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(done).toEqual(['conversation', 'late'])
})
