import { useLayoutEffect, useState } from 'react'
import { letGo } from './let-go'
import type { Size } from './tree-camera'

export function useCanvasSize(ref: React.RefObject<HTMLCanvasElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) {
      return
    }
    const measure = (): void => {
      const { clientWidth: width, clientHeight: height } = canvas
      const density = window.devicePixelRatio || 1
      canvas.width = Math.round(width * density)
      canvas.height = Math.round(height * density)
      setSize({ width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      letGo(canvas)
    }
  }, [ref])
  return size
}
