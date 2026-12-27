const numbers = (version: string): number[] =>
  version.split(/[.-]/, 3).map((part) => Number.parseInt(part, 10) || 0)

/** "0.4.1" is older than "0.10.0". */
export function isOlderThan(version: string, other: string): boolean {
  const [mine, theirs] = [numbers(version), numbers(other)]
  for (let at = 0; at < 3; at += 1) {
    const difference = (mine[at] ?? 0) - (theirs[at] ?? 0)
    if (difference !== 0) {
      return difference < 0
    }
  }
  return false
}
