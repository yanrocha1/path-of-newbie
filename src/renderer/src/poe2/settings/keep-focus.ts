/** Narrow windows show the menu or the page, never both, so the button just pressed may be gone.
 *  The keyboard then goes on from the page's back button, or from the menu's current item. */
export function keepFocus(window: HTMLElement): void {
  const focused = document.activeElement
  if (focused && focused !== window && window.contains(focused) && focused.checkVisibility()) {
    return
  }
  for (const place of ['.settings-back button', '.settings-menu [aria-current="page"]']) {
    const button = window.querySelector<HTMLElement>(place)
    if (button?.checkVisibility()) {
      button.focus()
      return
    }
  }
}
