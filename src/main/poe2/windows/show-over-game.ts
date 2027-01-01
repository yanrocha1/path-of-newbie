// Shows a window over the game so that a press in it brings only it forward. Windows may refuse to put the
// app in front as it starts, and still hold its main window as the active one inside the app: the first
// press in any other window of the app would bring that one up over the game first. Only our own windows are
// asked about and told anything.
import { createRequire } from 'node:module'
import type { WindowNumber } from './windows-in-front'

export type OwnActive = {
  /** The one Windows holds as active inside the app, whoever is in front. 0 for none. */
  readonly active: () => WindowNumber
  readonly front: () => WindowNumber
  /** Leaves the app with no active window, as when another program is in front. */
  readonly letGo: () => void
}

type Load = (library: string) => { func: (signature: string) => (...given: unknown[]) => unknown }

const IS_TOOL = 0x80
const IS_POPUP = 0x80000000
const AWAY = -32000

export function askOwnActive(): OwnActive | null {
  if (process.platform !== 'win32') {
    return null
  }
  try {
    // The same bridge that already runs the engine.
    const { load } = createRequire(__filename)('koffi') as { load: Load }
    const user32 = load('user32.dll')
    const active = user32.func('intptr_t __stdcall GetActiveWindow()')
    const front = user32.func('intptr_t __stdcall GetForegroundWindow()')
    const activate = user32.func('intptr_t __stdcall SetActiveWindow(intptr_t window)')
    const destroy = user32.func('bool __stdcall DestroyWindow(intptr_t window)')
    const create = user32.func(
      'intptr_t __stdcall CreateWindowExW(uint32_t more, str16 kind, str16 title, uint32_t style, int x, int y, int width, int height, intptr_t owner, intptr_t menu, intptr_t program, intptr_t given)'
    )
    return {
      active: () => Number(active()),
      front: () => Number(front()),
      letGo: () => {
        // Windows takes no "none" for an answer: it passes to one nobody sees, which is then gone.
        const passing = create(IS_TOOL, 'STATIC', '', IS_POPUP, AWAY, AWAY, 1, 1, 0, 0, 0, 0)
        if (Number(passing) !== 0) {
          activate(passing)
          destroy(passing)
        }
      }
    }
  } catch (error) {
    console.error('[poe2] the active window of the app cannot be known', error)
    return null
  }
}

let asked: OwnActive | null | undefined
const ownActive = (): OwnActive | null => (asked === undefined ? (asked = askOwnActive()) : asked)

/** Inactive: the game keeps the keyboard until a press in it. */
export function showOverGame(
  window: Pick<Electron.BrowserWindow, 'showInactive'>,
  windows: OwnActive | null = ownActive()
): void {
  const active = windows?.active() ?? 0
  if (windows && active !== 0 && active !== windows.front()) {
    windows.letGo()
  }
  window.showInactive()
}
