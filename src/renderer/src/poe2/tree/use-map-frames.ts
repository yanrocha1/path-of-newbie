import { useCallback, useEffect, useRef } from 'react'
import { isMotionOff } from '../motion/motion'
import type { MovingCamera } from './moving-camera'

/** One drawing per frame, however many times it is asked for, and more while the camera has a way to
 *  go. */
export function useMapFrames(camera: MovingCamera, draw: () => void): () => void {
  const latest = useRef(draw)
  useEffect(() => {
    latest.current = draw
  })
  const frame = useRef({ id: 0, last: 0 })
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current.id)
      frame.current.id = 0
    },
    []
  )
  return useCallback(() => {
    const run = (now: number): void => {
      const past = frame.current.last ? Math.min(50, now - frame.current.last) : 16
      const isStill = isMotionOff()
      const isMoving = camera.step(isStill ? Infinity : past)
      frame.current = { id: isMoving ? requestAnimationFrame(run) : 0, last: isMoving ? now : 0 }
      latest.current()
    }
    if (frame.current.id === 0) {
      frame.current.id = requestAnimationFrame(run)
    }
  }, [camera])
}
