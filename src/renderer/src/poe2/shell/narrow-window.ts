// The same width at which the styles show one side at a time.
const NARROW = '(max-width: 760px)'

export const isNarrow = (): boolean => window.matchMedia(NARROW).matches

export function watchNarrow(changed: () => void): () => void {
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
