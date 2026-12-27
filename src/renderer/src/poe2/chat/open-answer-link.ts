import { openPage } from '../browser/open-page'

/** Words of the AI or of the person. The app's own notices stay out: theirs lead to signing in. */
const LINK_IN_WORDS = '[data-native-chat-message-author] .native-chat-markdown a[href]'
/** They have their own click, and say where they lead. */
const OWN_CLICK = 'button, [data-native-chat-remote-image-gate]'

/** A site's link in the conversation opens in the Browser tab, and the trade site outside. Without
 *  this it would leave as any link of Orca's window does, straight to the person's own browser. */
export function openAnswerLink(event: React.MouseEvent<HTMLElement>): void {
  const { target } = event
  // The right button also counts as a click here, and only opens the menu.
  if (event.button > 1 || !(target instanceof Element) || target.closest(OWN_CLICK)) {
    return
  }
  const link = target.closest<HTMLAnchorElement>(LINK_IN_WORDS)
  if (!link || !/^https?:$/.test(link.protocol)) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  // The second press of a double click.
  if (event.detail < 2) {
    openPage(link.href)
  }
}
