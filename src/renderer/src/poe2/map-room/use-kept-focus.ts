import { useLayoutEffect, useRef } from 'react'

/** Where to go on from, the first that is there. */
const AFTER_CHOICE = ['.main-choice-head button']
const AFTER = [
  '.atlas-draft input',
  '.atlas-build button',
  '.count button',
  '.mr-part[tabindex]',
  '.mr-search input'
]

/** When what had the focus goes away, the focus goes to what took its place, never to the page. */
export function useKeptFocus(
  box: React.RefObject<HTMLElement | null>
): Pick<React.DOMAttributes<HTMLElement>, 'onFocus' | 'onBlur'> {
  const last = useRef<{ element: Element; wasChoice: boolean } | null>(null)
  useLayoutEffect(() => {
    if (last.current && !last.current.element.isConnected) {
      const places = [...(last.current.wasChoice ? AFTER_CHOICE : []), ...AFTER]
      last.current = null
      if (document.activeElement === document.body) {
        const found = places.map((place) => box.current?.querySelector<HTMLElement>(place))
        found.find(Boolean)?.focus({ preventScroll: true })
      }
    }
  })
  return {
    onFocus: ({ target }) => {
      last.current = { element: target, wasChoice: target.closest('.main-options') !== null }
    },
    // One that is taken away does not say it: this is the person leaving.
    onBlur: () => {
      last.current = null
    }
  }
}
