// The app's own window never gets smaller than its screens can be read in.
import { screen, type BrowserWindow } from 'electron'
import { fitWindow, leastWindow } from '../../../shared/poe2/windows/least-size'

type Kept = { factor: number; frame: { width: number; height: number } }

const kept = new WeakMap<BrowserWindow, Kept>()

const isApart = (window: BrowserWindow): boolean =>
  window.isMaximized() || window.isMinimized() || window.isFullScreen()

function fit(window: BrowserWindow, whole = false): void {
  const state = kept.get(window)
  if (!state || window.isDestroyed()) {
    return
  }
  const now = window.getBounds()
  const { workArea } = screen.getDisplayMatching(now)
  // Maximized, what Windows says of the frame is not what a loose window has.
  if (!isApart(window)) {
    const page = window.getContentBounds()
    state.frame = { width: now.width - page.width, height: now.height - page.height }
  }
  const least = leastWindow(state.factor, workArea, state.frame)
  window.setMinimumSize(least.width, least.height)
  if (isApart(window)) {
    return
  }
  const place = fitWindow(now, least, workArea, whole)
  if (
    place.x !== now.x ||
    place.y !== now.y ||
    place.width !== now.width ||
    place.height !== now.height
  ) {
    window.setBounds(place)
  }
}

/** The whole app was made larger or smaller. */
export function followAppSize(window: BrowserWindow, factor: number): void {
  const state = kept.get(window)
  if (state && state.factor !== factor) {
    state.factor = factor
    fit(window)
  }
}

export function keepLeastSize(window: BrowserWindow, factor: number): void {
  let moving: ReturnType<typeof setTimeout> | null = null
  const settle = (): void => fit(window)
  const bringWhole = (): void => fit(window, true)
  kept.set(window, { factor, frame: { width: 0, height: 0 } })
  bringWhole()
  // Only after it was let go: a size changed in the hand would fight the pointer.
  if (process.platform === 'linux') {
    window.on('move', () => {
      if (moving) {
        clearTimeout(moving)
      }
      moving = setTimeout(settle, 300)
    })
  } else {
    window.on('moved', settle)
  }
  window.on('unmaximize', bringWhole)
  window.on('restore', bringWhole)
  window.on('leave-full-screen', bringWhole)
  screen.on('display-added', bringWhole)
  screen.on('display-removed', bringWhole)
  screen.on('display-metrics-changed', bringWhole)
  window.on('closed', () => {
    if (moving) {
      clearTimeout(moving)
    }
    screen.off('display-added', bringWhole)
    screen.off('display-removed', bringWhole)
    screen.off('display-metrics-changed', bringWhole)
  })
}
