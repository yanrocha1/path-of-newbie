/** Closed list of build-import failure reasons, for screens to translate into plain words. */
export type Poe2BuildErrorCode =
  | 'invalid-code'
  | 'poe1-build'
  | 'unknown-version'
  | 'bad-file'
  | 'too-large'
  | 'link-not-accepted'
  | 'offline'
  | 'site-unreachable'
  | 'not-saved'
  /** The list of kept builds is full: none leaves by itself. */
  | 'too-many'

export type Poe2BuildErrorPayload = {
  readonly code: Poe2BuildErrorCode
}

export class Poe2BuildError extends Error {
  readonly code: Poe2BuildErrorCode

  constructor(code: Poe2BuildErrorCode, detail?: string, options?: ErrorOptions) {
    super(detail ? `${code}: ${detail}` : code, options)
    this.name = 'Poe2BuildError'
    this.code = code
  }
}

export function isPoe2BuildError(error: unknown): error is Poe2BuildError {
  return error instanceof Poe2BuildError
}

export function toPoe2BuildErrorCode(error: unknown): Poe2BuildErrorCode {
  return isPoe2BuildError(error) ? error.code : 'invalid-code'
}
