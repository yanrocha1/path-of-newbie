// A version as its author writes it: "0.9.1", now and then with a letter for a small repair.

const VERSION = /^v?(\d{1,4}(?:\.\d{1,4}){1,3})([a-z]?)$/i

/** Null for anything that is not a version: it goes in addresses and in the name of a folder. */
export const versionIn = (tag: string): string | null => (VERSION.test(tag) ? tag : null)

function partsOf(version: string): readonly number[] | null {
  const [, numbers, letter = ''] = VERSION.exec(version) ?? []
  return numbers
    ? [
        ...numbers.split('.').map(Number),
        ...Array.from({ length: 4 - numbers.split('.').length }, () => 0),
        letter ? letter.toLowerCase().charCodeAt(0) : 0
      ]
    : null
}

/** False when either is not a version: then nothing is offered. */
export function isLater(one: string, other: string): boolean {
  const [mine, theirs] = [partsOf(one), partsOf(other)]
  if (!mine || !theirs) {
    return false
  }
  const at = mine.findIndex((part, index) => part !== theirs[index])
  return at !== -1 && mine[at]! > theirs[at]!
}
