import { inflateRawSync, inflateSync } from 'node:zlib'
import { Poe2BuildError } from '../../../shared/poe2/build'
import { MAX_POB_CODE_BYTES, MAX_POB_XML_BYTES } from './build-limits'

const BASE64_CLEAN_RE = /^[A-Za-z0-9+/=]+$/
const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true })

function isBufferTooLargeError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ERR_BUFFER_TOO_LARGE'
  )
}

function inflateBounded(compressed: Buffer): Buffer {
  try {
    return inflateSync(compressed, { maxOutputLength: MAX_POB_XML_BYTES })
  } catch (error) {
    if (isBufferTooLargeError(error)) {
      throw new Poe2BuildError('too-large', 'decompressed build exceeds size limit', {
        cause: error
      })
    }
    try {
      return inflateRawSync(compressed, { maxOutputLength: MAX_POB_XML_BYTES })
    } catch (rawError) {
      if (isBufferTooLargeError(rawError)) {
        throw new Poe2BuildError('too-large', 'decompressed build exceeds size limit', {
          cause: rawError
        })
      }
      throw new Poe2BuildError('invalid-code', 'failed to decompress PoB code', { cause: rawError })
    }
  }
}

/** Validates an already-uncompressed XML payload (e.g. chosen from disk). */
export function validateRawPobXml(rawXml: string): string {
  if (typeof rawXml !== 'string') {
    throw new Poe2BuildError('invalid-code', 'build XML must be a string')
  }
  if (Buffer.byteLength(rawXml, 'utf8') > MAX_POB_XML_BYTES) {
    throw new Poe2BuildError('too-large', 'XML file exceeds size limit')
  }
  const withoutBom = rawXml.startsWith('\uFEFF') ? rawXml.slice(1) : rawXml
  const trimmed = withoutBom.trim()
  if (!trimmed || !trimmed.startsWith('<') || trimmed.includes('\0')) {
    throw new Poe2BuildError('invalid-code', 'input is not a valid PoB XML document')
  }
  return trimmed
}

/**
 * Decodes a pasted or downloaded Path of Building code (URL-safe base64 + zlib)
 * into bounded UTF-8 XML text. Also accepts raw XML directly if pasted.
 */
export function decodePobCode(rawInput: string): string {
  if (typeof rawInput !== 'string') {
    throw new Poe2BuildError('invalid-code', 'build code must be a string')
  }
  const trimmed = rawInput.trim()
  if (!trimmed) {
    throw new Poe2BuildError('invalid-code', 'build code is empty')
  }

  // Raw XML pasted directly (or served directly by an endpoint).
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<PathOfBuilding')) {
    return validateRawPobXml(trimmed)
  }

  if (Buffer.byteLength(trimmed, 'utf8') > MAX_POB_CODE_BYTES) {
    throw new Poe2BuildError('too-large', 'build code exceeds maximum input size')
  }

  // Reject HTML pages or obvious non-PoB text early.
  if (trimmed.startsWith('<') || trimmed.startsWith('{')) {
    throw new Poe2BuildError('invalid-code', 'input looks like HTML or JSON, not a PoB code')
  }

  const compact = trimmed.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (compact.length < 12 || !BASE64_CLEAN_RE.test(compact)) {
    throw new Poe2BuildError('invalid-code', 'build code is not valid base64')
  }

  const remainder = compact.length % 4
  if (remainder === 1) {
    throw new Poe2BuildError('invalid-code', 'build code has invalid base64 length')
  }
  const padded = remainder === 0 ? compact : compact + '='.repeat(4 - remainder)
  const compressed = Buffer.from(padded, 'base64')
  if (compressed.length < 2) {
    throw new Poe2BuildError('invalid-code', 'build code decoded to empty buffer')
  }

  const inflated = inflateBounded(compressed)
  if (inflated.byteLength > MAX_POB_XML_BYTES) {
    throw new Poe2BuildError('too-large', 'decompressed build exceeds size limit')
  }

  let xml: string
  try {
    xml = utf8FatalDecoder.decode(inflated)
  } catch (error) {
    throw new Poe2BuildError('invalid-code', 'decompressed build is not valid UTF-8', {
      cause: error
    })
  }

  return validateRawPobXml(xml)
}
