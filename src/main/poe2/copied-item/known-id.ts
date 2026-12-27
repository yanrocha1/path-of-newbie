const LONGEST_ID = 80

export function knownId(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > LONGEST_ID) {
    throw new Error('Blocked by Path of Newbie: invalid copied item')
  }
  return raw
}
