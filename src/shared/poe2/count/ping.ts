// All that leaves the PC to count how many use the app: this number, the version, and that it is open.
export const PING_TYPE = 'application/x-path-of-newbie-open'
export const MOST_PING_BYTES = 200

/** The rhythm of the app, in minutes. The service may ask for a slower one, never for a faster one. */
export const PING_MINUTES = 15
export const MOST_PING_MINUTES = 24 * 60

const DRAWN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/

export type Ping = {
  /** Drawn by the app; it says nothing of the person nor of the PC. */
  readonly id: string
  readonly version: string
}

export const isDrawnNumber = (value: unknown): value is string =>
  typeof value === 'string' && DRAWN.test(value)

export const writePing = ({ id, version }: Ping): string => JSON.stringify({ id, version })

/** Null for anything with a field more or less than the two. */
export function readPing(text: string): Ping | null {
  try {
    const said: unknown = JSON.parse(text)
    const { id, version } = Object(said)
    return isDrawnNumber(id) &&
      typeof version === 'string' &&
      VERSION.test(version) &&
      Object.keys(Object(said)).length === 2
      ? { id, version }
      : null
  } catch {
    return null
  }
}
