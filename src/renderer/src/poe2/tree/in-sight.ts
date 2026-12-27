import type { Size } from './tree-camera'

export type Part = { left: number; right: number; top: number; bottom: number }

/** The part of a map that is on the screen: a low window shows only its beginning. */
export function inSight(map: Element | null | undefined, size: Size, free: Part | null): Part {
  const part = free ?? { left: 0, top: 0, right: size.width, bottom: size.height }
  const top = map?.getBoundingClientRect().top ?? 0
  return {
    ...part,
    top: Math.max(part.top, -top),
    bottom: Math.min(part.bottom, window.innerHeight - top)
  }
}
