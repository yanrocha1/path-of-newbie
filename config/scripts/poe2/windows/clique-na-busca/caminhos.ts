// Experimento: jeitos de a janela principal não ser a ativa do app quando a busca aparece.
import type { BrowserWindow } from 'electron'
const { load } = require('koffi')
const u = load('user32.dll')
const create = u.func(
  'intptr_t __stdcall CreateWindowExW(uint32_t more, str16 kind, str16 title, uint32_t style, int x, int y, int width, int height, intptr_t owner, intptr_t menu, intptr_t program, intptr_t given)'
)
const activate = u.func('intptr_t __stdcall SetActiveWindow(intptr_t window)')
const active = u.func('intptr_t __stdcall GetActiveWindow()')
const front = u.func('intptr_t __stdcall GetForegroundWindow()')
let parked = 0
const park = (style: number) => {
  parked ||= Number(create(0x80, 'STATIC', '', style, -32000, -32000, 1, 1, 0, 0, 0, 0))
  const now = Number(active())
  if (now !== 0 && now !== Number(front()) && now !== parked) {
    activate(parked)
  }
}
export const PATHS: Record<string, (window: BrowserWindow) => void> = {
  sem: (w) => w.showInactive(),
  parada: (w) => (park(0x80000000), w.showInactive()),
  'parada-visivel': (w) => (park(0x90000000), w.showInactive()),
  'busca-ativa': (w) => {
    w.showInactive()
    if (Number(active()) !== Number(front())) {
      activate(Number(w.getNativeWindowHandle().readBigInt64LE()))
    }
  }
}
