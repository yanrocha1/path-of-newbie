import { isUseId } from '../use-build'

export const ROUTE_MARK = '[atlas route]'
/** The place of "none", when the route taken out was the first. */
export const NO_ROUTE = '00000000-0000-4000-8000-000000000000'
/** `isDone`: it was put in use at once, and the conversation shows one line of it, not the card. */
export const routeReceipt = (id: string, isDone = false): string =>
  `${ROUTE_MARK} ${id || NO_ROUTE}${isDone ? ' done' : ''}`

/** Only an id in the shape the app gives, on the first line of the tool's answer. */
export function routeIn(output: string): string | null {
  const id = /\[atlas route\] ([0-9a-f-]{36})(?![0-9a-f-])/.exec(output)?.[1]
  return isUseId(id) ? id : null
}
