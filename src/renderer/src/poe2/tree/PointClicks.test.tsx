// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { textsIn } from '../i18n/texts'
import { PointKeys, type PointClicks } from './PointClicks'
import type { TreePoint } from './tree-scene'

const point = (id: number): TreePoint => ({ node: { id, stats: [] } }) as unknown as TreePoint

it('does not come back to a pressed point once the keyboard has left it', async () => {
  const place = document.body.appendChild(document.createElement('div'))
  const root = createRoot(place)
  const onFocus = vi.fn()
  const clicks: PointClicks = { on: () => 'drop', press: () => show([1]) }
  // As on the map: a point let go leaves the list and is the next one, with a number of its own.
  const show = (taken: number[]): void =>
    root.render(
      <>
        {taken.includes(2) ? null : <button key="next" type="button" data-point={2} />}
        <PointKeys
          points={taken.map(point)}
          clicks={clicks}
          nameOf={({ node }) => String(node.id)}
          onFocus={onFocus}
          texts={textsIn('en')}
        />
      </>
    )
  await act(async () => show([1, 2]))
  const own = place.querySelector<HTMLElement>('.point-keys [data-point="2"]')!
  await act(async () => own.focus())
  await act(async () => own.click())
  const next = place.querySelector<HTMLElement>(':scope > [data-point="2"]')!
  expect(document.activeElement).toBe(next)

  onFocus.mockClear()
  await act(async () => next.blur())
  await act(async () => show([1, 2]))
  expect(document.activeElement).toBe(document.body)
  expect(onFocus).not.toHaveBeenCalled()
  await act(async () => root.unmount())
  place.remove()
})
