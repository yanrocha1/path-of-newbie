/** What the person already answered, kept so that it is not asked again. */
export const answeredOnce = (
  key: string
): { read: () => string | null; keep: (answered: string | null) => void } => ({
  read: () => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  keep: (answered) => {
    try {
      if (answered === null) {
        localStorage.removeItem(key)
      } else {
        localStorage.setItem(key, answered)
      }
    } catch {
      // It is asked again the next time.
    }
  }
})
