import { createContext, useContext } from 'react'
import type { Poe2Texts } from '../../i18n/texts'
import type { KnownName } from './known-names'

/** What the page is drawn with. The downloaded file has no stores to ask, so all of it comes here. */
export type PageContext = Pick<Poe2Texts, 't'> & {
  /** Off, what was marked as a spoiler gives place to a sign. */
  readonly spoilers: boolean
  /** The downloaded file: nothing in it can be pressed but the tabs and the links. */
  readonly isFile: boolean
  readonly known: (written: string) => KnownName | null
}

export const PageWith = createContext<PageContext | null>(null)

export function usePage(): PageContext {
  const context = useContext(PageWith)
  if (!context) {
    throw new Error('a page is drawn with its context')
  }
  return context
}
