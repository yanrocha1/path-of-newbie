// @vitest-environment happy-dom
import { act, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { MovingCamera } from './moving-camera'
import type { Camera } from './tree-camera'
import { MAP_AREA, useMapWheel } from './use-map-wheel'

function Map({ camera }: { camera: MovingCamera }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  useMapWheel(canvas, camera, () => {})
  return <canvas ref={canvas} />
}

const START = { x: 0, y: 0, scale: 0.3 }
const AT = { x: 450, y: 100 }

let close = async (): Promise<void> => {}
afterEach(() => close())

type Turn = WheelEventInit & { wheelDeltaY?: number; timeStamp?: number }

/** A map, and a wheel over any part of it with the numbers that Chromium gives. */
async function openMap(over?: React.ReactNode): Promise<{
  camera: MovingCamera
  place: HTMLElement
  turn: (init: Turn, on?: string) => WheelEvent
}> {
  const camera = new MovingCamera()
  camera.frame({ minX: -9000, minY: -9000, maxX: 9000, maxY: 9000 }, { width: 600, height: 400 })
  camera.lookAt(START)
  const place = document.body.appendChild(document.createElement('div'))
  const root = createRoot(place)
  await act(async () =>
    root.render(
      <section {...MAP_AREA}>
        <div>
          <Map camera={camera} />
        </div>
        {over}
      </section>
    )
  )
  close = async () => {
    await act(async () => root.unmount())
    place.remove()
  }
  let clock = 1000
  const turn = ({ wheelDeltaY, timeStamp, ...init }: Turn, on = 'canvas'): WheelEvent => {
    clock = timeStamp ?? clock + 16
    const event = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      clientX: AT.x,
      clientY: AT.y,
      ...init
    })
    const notches = wheelDeltaY ?? Math.trunc(-(init.deltaY ?? 0) * 1.2)
    for (const [name, value] of Object.entries({
      timeStamp: clock,
      wheelDeltaY: notches,
      // happy-dom leaves out what a wheel takes from a mouse.
      ctrlKey: init.ctrlKey ?? false,
      shiftKey: init.shiftKey ?? false,
      clientX: AT.x,
      clientY: AT.y
    })) {
      Object.defineProperty(event, name, { value })
    }
    place.querySelector(on)!.dispatchEvent(event)
    return event
  }
  return { camera, place, turn }
}

/** What is under the cursor. */
const under = ({ x, y, scale }: Camera): number[] => [
  x + (AT.x - 300) / scale,
  y + (AT.y - 200) / scale
]

/** One notch of each: how many events it comes in, and the numbers of each. */
const NOTCH: Record<string, { times: number; turn: Turn }> = {
  'a common mouse': { times: 1, turn: { deltaY: 100, wheelDeltaY: -120 } },
  'a high resolution one': { times: 8, turn: { deltaY: 12.5, wheelDeltaY: -15 } },
  'one step in 120 of a notch': { times: 120, turn: { deltaY: 100 / 120, wheelDeltaY: -1 } },
  'a smooth one, by its maker': { times: 3, turn: { deltaY: 33.33, wheelDeltaY: -40 } },
  'small steps that each say a whole notch': {
    times: 8,
    turn: { deltaY: 12.5, wheelDeltaY: -120 }
  },
  'Windows set to ten lines': { times: 1, turn: { deltaY: 333.33, wheelDeltaY: -120 } },
  'Windows set to one screen': {
    times: 1,
    turn: { deltaY: 1, deltaMode: WheelEvent.DOM_DELTA_PAGE, wheelDeltaY: -120 }
  },
  'Shift held, which turns it aside': {
    times: 1,
    turn: { deltaX: 100, deltaY: 0, wheelDeltaY: 0, shiftKey: true }
  }
}

for (const [mouse, { times, turn: one }] of Object.entries(NOTCH)) {
  it(`zooms at the cursor and by the same for a notch: ${mouse}`, async () => {
    const { camera, turn } = await openMap()
    const before = under(camera.now!)
    for (let n = 0; n < times; n += 1) {
      expect(turn(one).defaultPrevented).toBe(true)
    }
    camera.step(Infinity)
    expect(camera.now!.scale / START.scale).toBeCloseTo(0.8025, 2)
    const after = under(camera.now!)
    expect(after[0]).toBeCloseTo(before[0], 3)
    expect(after[1]).toBeCloseTo(before[1], 3)
  })
}

it('comes back to the same place after as much up as down', async () => {
  const { camera, turn } = await openMap()
  for (const deltaY of [-7, -31, -12.5, 12.5, 31, 7]) {
    turn({ deltaY, wheelDeltaY: -deltaY * 1.2 })
    camera.step(Infinity)
  }
  expect(camera.now!.scale).toBeCloseTo(START.scale, 6)
  expect(camera.now!.x).toBeCloseTo(0, 3)
})

it('moves only aside, and only when two fingers slide aside', async () => {
  const { camera, turn } = await openMap()
  turn({ deltaX: 40, deltaY: 6 })
  camera.step(Infinity)
  expect(camera.now).toEqual({ ...START, x: 40 / START.scale })

  // The same gesture turned downwards, with the fingers not quite straight.
  turn({ deltaX: 5, deltaY: 40 })
  camera.step(Infinity)
  expect(camera.now!.scale).toBeLessThan(START.scale)
})

it('follows a pinch, and a mouse with Ctrl held jumps no farther than without it', async () => {
  const { camera, turn } = await openMap()
  turn({ deltaY: -5, wheelDeltaY: 120, ctrlKey: true })
  camera.step(Infinity)
  const pinched = camera.now!.scale / START.scale
  expect(pinched).toBeCloseTo(1.0565, 3)

  turn({ deltaY: -100, wheelDeltaY: 120, ctrlKey: true })
  camera.step(Infinity)
  expect(camera.now!.scale / START.scale / pinched).toBeCloseTo(1.2461, 3)
})

it('answers over what is drawn on the map, and leaves a list there its own wheel', async () => {
  const { camera, place, turn } = await openMap(
    <>
      <b>label</b>
      <div style={{ overflowY: 'auto' }}>
        <i>list</i>
      </div>
    </>
  )
  const list = place.querySelector('i')!.parentElement!
  Object.defineProperties(list, { scrollHeight: { value: 500 }, clientHeight: { value: 100 } })
  expect(turn({ deltaY: 100, timeStamp: 1000 }, 'i').defaultPrevented).toBe(false)
  expect(camera.isMoved).toBe(false)

  expect(turn({ deltaY: 100, timeStamp: 2000 }, 'b').defaultPrevented).toBe(true)
  expect(camera.isMoved).toBe(true)
})

it('lets a page that is already scrolling go on when the map comes under the mouse', async () => {
  const { camera, turn } = await openMap()
  // The browser scrolled first, and only then looked for what is under the mouse.
  turn({ deltaY: 100, cancelable: false, timeStamp: 1000 })
  expect(turn({ deltaY: 100, timeStamp: 1080 }).defaultPrevented).toBe(false)
  expect(camera.isMoved).toBe(false)

  expect(turn({ deltaY: 100, timeStamp: 2000 }).defaultPrevented).toBe(true)
  expect(camera.isMoved).toBe(true)
})
