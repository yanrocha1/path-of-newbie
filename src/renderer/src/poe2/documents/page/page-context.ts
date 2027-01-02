import { createContext, useContext } from 'react'
import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import type { Poe2Texts } from '../../i18n/texts'
import type { KnownName } from './known-names'
import type { PaintingId } from './paintings'

/** One in several places of the file: kept once in its styles, by its number. */
export type SharedPicture = {
  readonly n: number
  readonly width: number
  readonly height: number
}

/** What the page is drawn with. The downloaded file has no stores to ask, so all of it comes here. */
export type PageContext = Pick<Poe2Texts, 't'> & {
  /** Off, what was marked as a spoiler gives place to a sign. */
  readonly spoilers: boolean
  readonly known: (written: string) => KnownName | null
  /** A painting of ours as the styles take it, or null when the person wants none. */
  readonly painting: (id: PaintingId) => string | null
  /** The person's own picture kept with the page. */
  readonly own: (name: string) => string | null
  /** The downloaded file: nothing in it can be pressed but the menu and the links, and the game's
   *  pictures are already in it. Null in the app, where each comes when it is seen. */
  readonly file: {
    readonly picture: (keys: readonly PictureKey[]) => string | null
    /** Null for one that shows in a single place. */
    readonly shared: (address: string) => SharedPicture | null
  } | null
}

export const PageWith = createContext<PageContext | null>(null)

export function usePage(): PageContext {
  const context = useContext(PageWith)
  if (!context) {
    throw new Error('a page is drawn with its context')
  }
  return context
}
