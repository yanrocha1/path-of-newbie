import { screen, type BrowserWindow } from 'electron'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

/** The strip a window is dragged by, and how much of its width must stay within reach. */
const BAR = 40
const GRIP = 120

const between = (value: number, least: number, most: number): number =>
  Math.min(Math.max(value, least), Math.max(least, most))

const shared = (a: number, aSize: number, b: number, bSize: number): number =>
  Math.min(a + aSize, b + bSize) - Math.max(a, b)

/** How much of the window the screen shows; below zero, how far away it is. */
function closeness(rect: WindowRect, area: WindowRect): number {
  const across = shared(rect.x, rect.width, area.x, area.width)
  const down = shared(rect.y, rect.height, area.y, area.height)
  return across > 0 && down > 0 ? across * down : Math.min(across, 0) + Math.min(down, 0)
}

/** The same place, moved only as much as it takes to keep the bar on a screen that exists. */
export function placeWithinReach(rect: WindowRect, areas: readonly WindowRect[]): WindowRect {
  const area = areas.toSorted((a, b) => closeness(rect, b) - closeness(rect, a))[0]
  if (!area) {
    return rect
  }
  const width = Math.min(rect.width, area.width)
  const height = Math.min(rect.height, area.height)
  return {
    x: between(rect.x, area.x - width + GRIP, area.x + area.width - GRIP),
    y: between(rect.y, area.y, area.y + area.height - BAR),
    width,
    height
  }
}

export const withinReach = (place: WindowRect): WindowRect =>
  placeWithinReach(
    place,
    screen.getAllDisplays().map(({ workArea }) => workArea)
  )

/** After it was dragged, or a monitor changed or left: the bar can always be reached. */
export function bringBack(window: BrowserWindow | null): void {
  if (!window || window.isDestroyed() || window.isMaximized() || window.isMinimized()) {
    return
  }
  const now = window.getBounds()
  const place = withinReach(now)
  if (
    place.x !== now.x ||
    place.y !== now.y ||
    place.width !== now.width ||
    place.height !== now.height
  ) {
    window.setBounds(place)
  }
}

let watching = false

/** Once, for as long as the app is open. */
export function followScreens(open: () => readonly (BrowserWindow | null)[]): void {
  if (watching) {
    return
  }
  watching = true
  const bringAll = (): void => open().forEach(bringBack)
  screen.on('display-removed', bringAll)
  screen.on('display-metrics-changed', bringAll)
}

/** Near the left edge of the main monitor, clear of its top corner. */
export function firstPlace(size: { width: number; height: number }): WindowRect {
  const { workArea } = screen.getPrimaryDisplay()
  return withinReach({
    x: workArea.x + 24,
    y: workArea.y + Math.round(workArea.height * 0.2),
    width: size.width,
    height: size.height
  })
}

function centred(area: WindowRect, size: { width: number; height: number }): WindowRect {
  const width = Math.min(size.width, area.width)
  const height = Math.min(size.height, area.height)
  return {
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2),
    width,
    height
  }
}

/** The second screen's: another monitor is there to be filled, else the middle of this one. */
export function firstSecondPlace(
  appWindow: BrowserWindow | null,
  size: { width: number; height: number }
): { place: WindowRect; fills: boolean } {
  const here = appWindow
    ? screen.getDisplayMatching(appWindow.getBounds())
    : screen.getPrimaryDisplay()
  const other = screen.getAllDisplays().find((display) => display.id !== here.id)
  return { place: centred((other ?? here).workArea, size), fills: other !== undefined }
}
