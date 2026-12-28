import { useEffect, useRef } from 'react'

const open: { readonly close: () => void }[] = []

const onKey = (event: KeyboardEvent): void => {
  const { target } = event
  // Elsewhere, in the conversation or a dialog, the key has its own use.
  const isHere =
    target === document.body || (target instanceof Element && target.closest('.main-body') !== null)
  if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented && isHere) {
    event.preventDefault()
    open.at(-1)?.close()
  }
}

/** Esc closes one thing at a time, the last one opened first. */
export function useEscape(isOpen: boolean, close: () => void): void {
  const now = useRef(close)
  useEffect(() => {
    now.current = close
  })
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const one = { close: () => now.current() }
    open.push(one)
    if (open.length === 1) {
      window.addEventListener('keydown', onKey)
    }
    return () => {
      open.splice(open.indexOf(one), 1)
      if (open.length === 0) {
        window.removeEventListener('keydown', onKey)
      }
    }
  }, [isOpen])
}
