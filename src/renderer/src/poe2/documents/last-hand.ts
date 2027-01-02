const TYPES_IN = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

let isOnKeys = false
if (typeof window !== 'undefined') {
  // Writing to the AI is not walking by the keyboard.
  const keys = ({ target }: Event): void => {
    isOnKeys = !(target instanceof Element && target.closest(TYPES_IN))
  }
  window.addEventListener('keydown', keys, true)
  window.addEventListener('pointerdown', () => (isOnKeys = false), true)
}

/** Whether the person is walking by the keyboard now: only then the ring of the focus says something. */
export const isWalkingByKeys = (): boolean => isOnKeys
