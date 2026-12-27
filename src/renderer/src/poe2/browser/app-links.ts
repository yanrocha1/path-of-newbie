import { tradePage } from '../../../../shared/poe2/web'

/** Orca's link code asks here first. Set by our shell, so that code keeps its own ways elsewhere. */
type LinkOpener = (url: string) => void
/** What the menu of a link in the conversation says for each place it can open. */
type LinkWords = { orca: string; system: string }

let opener: LinkOpener | null = null
let words: LinkWords | null = null

export function openLinksWith(open: LinkOpener): void {
  opener = open
}

export function nameLinkPlaces(named: LinkWords): void {
  words = named
}

export function appLinkOpener(): LinkOpener | null {
  return opener
}

/** Offered only in the person's own browser: the app never shows it. */
export function onlyOpensOutside(url: string | undefined): boolean {
  return opener !== null && tradePage(url) !== null
}

export function appLinkWords(): LinkWords | null {
  return words
}
