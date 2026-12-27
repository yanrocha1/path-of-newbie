type Entry = { id: string; displayName?: string }
type Listed<A extends Entry> = { accounts: A[]; activeAccountId: string | null }

/** What the sign-in needs from the service that keeps one AI's accounts. */
export type AccountKeeper<A extends Entry, S extends Listed<A>> = {
  /** At once: waiting here would leave a moment in which cancelling is not heard. */
  list: () => Listed<A>
  /** Signs in to a new account, in a folder of its own. */
  add: () => Promise<S>
  select: (id: string) => Promise<S>
  rename: (id: string, name: string) => S | Promise<S>
  remove: (id: string) => Promise<S>
  same: (one: A, other: A) => boolean
  /** Deletes what a sign-in that ended halfway left. */
  tidy: () => Promise<void>
}

/**
 * Every sign-in goes to a new folder, so none can overwrite an account that works. Only then the app
 * knows whose it is: the same person's replaces the older copy, any other stays beside it.
 *
 * `again` is the account the person asked to sign in to once more, or null to add one.
 */
export async function signInKeepingAccounts<A extends Entry, S extends Listed<A>>(
  keeper: AccountKeeper<A, S>,
  again: string | null
): Promise<S> {
  const before = keeper.list()
  let after: S
  try {
    after = await keeper.add()
  } finally {
    await keeper.tidy()
  }
  const entered = after.accounts.find(
    (account) => !before.accounts.some((earlier) => earlier.id === account.id)
  )
  if (!entered) {
    return after
  }
  const older = before.accounts.filter((account) => keeper.same(account, entered))
  const inUse = before.activeAccountId
  // A second account never takes the place of the one in use: that is another click of the person.
  const takesOver = !inUse || inUse === again || older.some((account) => account.id === inUse)
  const chosen = takesOver ? entered.id : inUse
  if (after.activeAccountId !== chosen) {
    after = await keeper.select(chosen)
  }
  const nickname = older.find((account) => account.displayName)?.displayName
  if (nickname) {
    after = await keeper.rename(entered.id, nickname)
  }
  for (const account of older) {
    try {
      after = await keeper.remove(account.id)
    } catch {
      // A conversation still ending may hold the folder. It stays in the list, to be removed there.
      console.warn('[poe2] the older copy of an account could not be removed yet')
    }
  }
  return after
}
