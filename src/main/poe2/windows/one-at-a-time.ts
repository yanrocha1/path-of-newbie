/** Of what the person opens over the game, only the one asked for last stays. */
export function createOneAtATime() {
  const closes = new Set<() => void>()
  return {
    /** Call what it returns as soon as this one is asked for, before looking for the game: it also calls off
     *  another that is still opening. */
    add(close: () => void): () => void {
      closes.add(close)
      return () => {
        for (const other of closes) {
          if (other !== close) {
            other()
          }
        }
      }
    }
  }
}
