/**
 * A sign-in asked for but whose program is not open yet: it waits in the queue or its folder is
 * being prepared. Giving up then must count too, or the browser would still open.
 */
export class SignInWaiting {
  private latest: { cancelled: boolean } | null = null

  /** `login`, given to a queued sign-in, opens nothing for a person who gave up meanwhile. */
  guard<T>(
    cancelledMessage: string,
    login: (home: string) => Promise<void>,
    signIn: (login: (home: string) => Promise<void>) => Promise<T>
  ): Promise<T> {
    return this.run(cancelledMessage, (begin) =>
      signIn(async (home) => {
        begin()
        await login(home)
      })
    )
  }

  /** `begin` goes right before the program opens; from there on the program's own cancel counts. */
  async run<T>(cancelledMessage: string, signIn: (begin: () => void) => Promise<T>): Promise<T> {
    const mine = { cancelled: false }
    const leave = (): void => {
      if (this.latest === mine) {
        this.latest = null
      }
    }
    this.latest = mine
    try {
      return await signIn(() => {
        if (mine.cancelled) {
          throw new Error(cancelledMessage)
        }
        leave()
      })
    } finally {
      leave()
    }
  }

  cancel(): boolean {
    if (!this.latest || this.latest.cancelled) {
      return false
    }
    this.latest.cancelled = true
    return true
  }
}
