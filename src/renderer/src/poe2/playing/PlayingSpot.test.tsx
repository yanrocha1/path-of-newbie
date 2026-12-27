// @vitest-environment happy-dom
import { act, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { PlayingSpot } from './PlayingSpot'

it('gives the map a drag that began on the number, and never a mouse with no button down', async () => {
  const canvas = createRef<HTMLCanvasElement>()
  const place = document.body.appendChild(document.createElement('div'))
  const root = createRoot(place)
  await act(async () =>
    root.render(
      <>
        <canvas ref={canvas} />
        <PlayingSpot
          id={1}
          className="pl-spot"
          number={1}
          said="1"
          tip={null}
          canvas={canvas}
          keep={() => {}}
          onPress={() => {}}
        />
      </>
    )
  )
  const starts: number[] = []
  canvas.current!.addEventListener('pointerdown', ({ clientX }) => starts.push(clientX))
  const spot = place.querySelector('button')!
  // happy-dom has no real capture: this is what the browser goes by.
  const captured: number[] = []
  spot.setPointerCapture = (id) => captured.push(id)
  const point = (type: string, clientX: number, buttons: number): void => {
    spot.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 7, button: 0, buttons, clientX })
    )
  }

  point('pointerdown', 100, 1)
  expect(captured).toEqual([7])
  // The button came up somewhere the page did not see.
  point('pointermove', 120, 0)
  point('pointermove', 140, 0)
  expect(starts).toEqual([])

  point('pointerdown', 200, 1)
  point('pointermove', 260, 1)
  expect(starts).toEqual([200])
  await act(async () => root.unmount())
})
