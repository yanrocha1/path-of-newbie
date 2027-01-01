// Gives the keyboard back to the window that had it before the small one took it. Windows is asked
// for one thing, the number of the window in front, and told one thing, to put that window in front
// again. No title, program or content is read, no key or click is made, and no key is listened to.
// Before a press in the small window, rest-app.ts keeps the app's main one from coming with it.
import { createRequire } from 'node:module'
import { restApp } from './rest-app'
import { windowsInFront, type WindowNumber } from './windows-in-front'

export type FrontWindows = {
  front: () => WindowNumber
  exists: (window: WindowNumber) => boolean
  /** False when Windows refuses. */
  bring: (window: WindowNumber) => boolean
}

type Load = (library: string) => { func: (signature: string) => (...given: unknown[]) => unknown }

function windowsOwn(): FrontWindows | null {
  const inFront = windowsInFront()
  if (!inFront) {
    return null
  }
  try {
    // The same bridge that already runs the engine; loaded only once the small window opens.
    const { load } = createRequire(__filename)('koffi') as { load: Load }
    const user32 = load('user32.dll')
    const isWindow = user32.func('bool __stdcall IsWindow(intptr_t window)')
    const isVisible = user32.func('bool __stdcall IsWindowVisible(intptr_t window)')
    const bring = user32.func('bool __stdcall SetForegroundWindow(intptr_t window)')
    return {
      front: inFront.front,
      exists: (window) => isWindow(window) === true && isVisible(window) === true,
      bring: (window) => bring(window) === true
    }
  } catch (error) {
    console.error('[poe2] the window in front cannot be known', error)
    return null
  }
}

/** Remembers who had the keyboard, for as long as the small window is on the screen. */
export function createKeyboardReturn(own: WindowNumber, load: () => FrontWindows | null) {
  const windows = load()
  let before: WindowNumber = 0
  return {
    /** Called while the small window does not have the keyboard: whoever is in front has it. */
    look(): void {
      const front = windows?.front() ?? 0
      if (front !== 0 && front !== own) {
        before = front
      }
    },
    /** False when that window is gone, or Windows refused. */
    giveBack: (): boolean =>
      windows !== null && before !== 0 && windows.exists(before) && windows.bring(before)
  }
}

export type KeyboardReturn = ReturnType<typeof createKeyboardReturn>

type SmallWindow = Pick<
  Electron.BrowserWindow,
  'isFocused' | 'isDestroyed' | 'getNativeWindowHandle' | 'hookWindowMessage' | 'blur'
> & { webContents: Pick<Electron.WebContents, 'on'> }

/** The mouse came over the window's bar, or is about to make the window active. */
const BAR_MOUSE_MOVED = 0x00a0
const MOUSE_ACTIVATES = 0x0021

/** Follows one small window. The mouse has to come over it before it can take the keyboard, and
 *  Windows tells us of that as it tells any window about its own mouse. */
export function followKeyboard(
  window: SmallWindow,
  load: () => FrontWindows | null = windowsOwn,
  rest: () => void = restApp
): { look: () => void; giveBack: () => void } {
  const handle = window.getNativeWindowHandle()
  const own = handle.length >= 8 ? Number(handle.readBigInt64LE()) : handle.readInt32LE()
  const keyboard = createKeyboardReturn(own, load)
  const look = (): void => {
    if (!window.isDestroyed() && !window.isFocused()) {
      keyboard.look()
      // Last thing before a press in it: only this one may come over the game.
      rest()
    }
  }
  window.webContents.on('before-mouse-event', look)
  if (process.platform === 'win32') {
    window.hookWindowMessage(BAR_MOUSE_MOVED, look)
    window.hookWindowMessage(MOUSE_ACTIVATES, look)
  }
  return {
    look,
    giveBack(): void {
      // Without an answer from Windows, the next window behind takes it.
      if (!window.isDestroyed() && window.isFocused() && !keyboard.giveBack()) {
        window.blur()
      }
    }
  }
}
