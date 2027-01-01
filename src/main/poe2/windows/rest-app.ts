// Keeps the app's own windows from coming up over the game with the one that was pressed. Windows may refuse
// to put the app in front and still hold its main window as the active one inside the app, and the first
// press in any other window of the app brings the active one up first. So while another program is in front,
// the active one is a window of ours that nobody sees. It is never destroyed: some Windows would hand its
// turn back to the main one. Only windows of this app are told anything.
import { createRequire } from 'node:module'
import type { WindowNumber } from './windows-in-front'

export type OwnActive = {
  /** The one Windows holds as active inside the app, whoever is in front. 0 for none. */
  readonly active: () => WindowNumber
  readonly front: () => WindowNumber
  readonly activate: (window: WindowNumber) => void
  /** A window that is never on the screen. 0 when Windows refuses. */
  readonly makeUnseen: () => WindowNumber
}

type Load = (library: string) => { func: (signature: string) => (...given: unknown[]) => unknown }

/** WS_EX_TOOLWINDOW and WS_POPUP, without WS_VISIBLE. */
const IS_TOOL = 0x80
const IS_POPUP = 0x80000000

function askOwnActive(): OwnActive | null {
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
    const create = user32.func(
      'intptr_t __stdcall CreateWindowExW(uint32_t more, str16 kind, str16 title, uint32_t style, int x, int y, int width, int height, intptr_t owner, intptr_t menu, intptr_t program, intptr_t given)'
    )
    return {
      active: () => Number(active()),
      front: () => Number(front()),
      activate: (window) => void activate(window),
      makeUnseen: () => Number(create(IS_TOOL, 'STATIC', '', IS_POPUP, 0, 0, 1, 1, 0, 0, 0, 0))
    }
  } catch (error) {
    console.error('[poe2] the active window of the app cannot be known', error)
    return null
  }
}

/** Asks Windows only when first used. */
export function createRestApp(load: () => OwnActive | null = askOwnActive): () => void {
  let windows: OwnActive | null | undefined
  let unseen: WindowNumber = 0
  return () => {
    windows = windows === undefined ? load() : windows
    const active = windows?.active() ?? 0
    // In front for real, the app is the person's.
    if (!windows || active === 0 || active === unseen || active === windows.front()) {
      return
    }
    unseen ||= windows.makeUnseen()
    if (unseen !== 0) {
      windows.activate(unseen)
    }
  }
}

/** One for the whole app: it is the same unseen window for all. */
export const restApp = createRestApp()
