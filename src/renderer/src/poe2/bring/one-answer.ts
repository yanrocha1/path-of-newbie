let isAnswering = false
/** A second press while the first answer is still being done does nothing. */
export const once =
  <T extends readonly unknown[]>(answer: (...said: T) => Promise<void>) =>
  async (...said: T): Promise<void> => {
    if (isAnswering) {
      return
    }
    isAnswering = true
    try {
      await answer(...said)
    } finally {
      isAnswering = false
    }
  }
