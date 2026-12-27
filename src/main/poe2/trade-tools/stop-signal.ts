import { AsyncLocalStorage } from 'node:async_hooks'

/** Of the call under way, whoever in it asks the site. */
export const stopSignal = new AsyncLocalStorage<AbortSignal>()
