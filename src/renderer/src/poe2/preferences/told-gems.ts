let orderNow: () => object | null = () => null

/** Asked at each save: the order of the gems and the marks change during a conversation. */
export function tellOfGems(read: () => object | null): void {
  orderNow = read
}

export const gemsToTell = (): object | null => orderNow()
