import { useEffect, useId, useRef } from 'react'
import type { Camera, Size } from '../tree/tree-camera'
import type { TreePoint } from '../tree/tree-scene'
import { closeTip, dropTip, leaveTip, pinTip, showTip, useTip, type TipAnchor } from './tip-store'
import type { TipSubject } from './tip-view'

type TreeTip = {
  over: (point: TreePoint | null) => void
  hold: (point: TreePoint) => void
  /** The map moved under the hint. */
  close: () => void
}

/** Hints over a drawing, where the points are not elements of the page. */
export function useTreeTip(props: {
  canvas: React.RefObject<HTMLCanvasElement | null>
  /** Where the map looks now: it moves without the page being drawn again. */
  cameraNow: () => Camera | null
  size: Size | null
  tipOf: ((point: TreePoint) => TipSubject | null) | undefined
}): TreeTip {
  const { canvas, cameraNow, size, tipOf } = props
  const map = useId()
  const last = useRef<string | null>(null)
  const drop = (): void => {
    if (last.current) {
      dropTip(last.current)
      last.current = null
    }
  }
  useEffect(() => drop, [])
  const anchorOf = (point: TreePoint): TipAnchor | null => {
    const subject = tipOf?.(point)
    const camera = cameraNow()
    if (!subject || !camera || !size) {
      return null
    }
    const x = (point.x - camera.x) * camera.scale + size.width / 2
    const y = (point.y - camera.y) * camera.scale + size.height / 2
    const reach = Math.max(6, point.radius * camera.scale)
    return {
      owner: `${map}:${point.node.id}`,
      subject,
      boxOf: () => {
        const box = canvas.current?.getBoundingClientRect()
        return box
          ? {
              left: box.left + x - reach,
              right: box.left + x + reach,
              top: box.top + y - reach,
              bottom: box.top + y + reach
            }
          : null
      }
    }
  }
  return {
    over: (point) => {
      const owner = point && `${map}:${point.node.id}`
      if (owner && useTip.getState().tip?.owner === owner) {
        return
      }
      const anchor = point && anchorOf(point)
      if (anchor) {
        last.current = anchor.owner
        showTip(anchor)
      } else if (last.current) {
        leaveTip(last.current)
      }
    },
    hold: (point) => {
      const anchor = anchorOf(point)
      const { tip } = useTip.getState()
      if (anchor && tip?.pinned && tip.owner === anchor.owner) {
        closeTip()
      } else if (anchor) {
        last.current = anchor.owner
        pinTip(anchor)
      }
    },
    close: drop
  }
}
