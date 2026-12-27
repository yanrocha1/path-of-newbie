// The one place that asks Windows what is in front: the number of that window, the number of its program
// and where it is. Nothing is opened, read or sent in the game, and no title is asked for.
import { createRequire } from 'node:module'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

/** Windows' own number for a window. */
export type WindowNumber = number

export type WindowInFront = {
  readonly front: () => WindowNumber
  readonly programOf: (window: WindowNumber) => number
  /** In the pixels of the screen, whatever the scale. */
  readonly placeOf: (window: WindowNumber) => WindowRect | null
  /** Whether a program draws straight to the screen, so that no other window is seen over it. */
  readonly isScreenTaken: () => boolean
}

/** QUNS_RUNNING_D3D_FULL_SCREEN. A game in a window that fills the screen is another number. */
const EXCLUSIVE_FULL_SCREEN = 3

type Load = (library: string) => { func: (signature: string) => (...given: unknown[]) => unknown }

/** Never true by guess: with no answer from Windows, the game counts as any other window. */
function askScreenTaken(load: Load): () => boolean {
  try {
    const stateNow = load('shell32.dll').func(
      'int32_t __stdcall SHQueryUserNotificationState(int32_t *state)'
    )
    return () => {
      const state = new Int32Array(1)
      return stateNow(state) === 0 && state[0] === EXCLUSIVE_FULL_SCREEN
    }
  } catch (error) {
    console.error('[poe2] a full screen game cannot be told from the others', error)
    return () => false
  }
}

export function askWindowsInFront(): WindowInFront | null {
  if (process.platform !== 'win32') {
    return null
  }
  try {
    // The same bridge that already runs the engine.
    const { load } = createRequire(__filename)('koffi') as { load: Load }
    const user32 = load('user32.dll')
    const front = user32.func('intptr_t __stdcall GetForegroundWindow()')
    const programOf = user32.func(
      'uint32_t __stdcall GetWindowThreadProcessId(intptr_t window, uint32_t *program)'
    )
    const rectOf = user32.func('bool __stdcall GetWindowRect(intptr_t window, int32_t *rect)')
    return {
      front: () => Number(front()),
      programOf: (window) => {
        const program = new Uint32Array(1)
        programOf(window, program)
        return program[0]
      },
      placeOf: (window) => {
        const rect = new Int32Array(4)
        if (rectOf(window, rect) !== true) {
          return null
        }
        const [x, y, right, bottom] = rect
        return { x, y, width: right - x, height: bottom - y }
      },
      isScreenTaken: askScreenTaken(load)
    }
  } catch (error) {
    console.error('[poe2] the window in front cannot be known', error)
    return null
  }
}

let asked: WindowInFront | null | undefined

/** Null where it cannot be known. */
export function windowsInFront(): WindowInFront | null {
  if (asked === undefined) {
    asked = askWindowsInFront()
  }
  return asked
}

/** Windows' number for the program in front; 0 when there is none. */
export function programInFront(): number {
  const windows = windowsInFront()
  const window = windows?.front() ?? 0
  return windows && window !== 0 ? windows.programOf(window) : 0
}
