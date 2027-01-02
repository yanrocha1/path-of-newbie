// The thread that gives the clicks back to the game when the app stops with the panel open: a stopped app can
// close nothing. It only speaks of our own window, and asks Windows for the one thing that does not need that
// window to answer: to make it wholly transparent, and what is wholly transparent takes no click.
import { createRequire } from 'node:module'
import { workerData } from 'node:worker_threads'
import { createWatcher, watchForever, type PanelSignals } from './panel-guard-signals'

type Load = (library: string) => { func: (signature: string) => (...given: unknown[]) => unknown }

const BY_ALPHA = 2

const { load } = createRequire(__filename)('koffi') as { load: Load }
const fade = load('user32.dll').func(
  'bool __stdcall SetLayeredWindowAttributes(intptr_t window, uint32_t key, uint8_t alpha, uint32_t how)'
)
const signals = workerData as PanelSignals
watchForever(
  signals,
  createWatcher(signals, (window) => void fade(window, 0, 0, BY_ALPHA))
)
