import { createHash } from 'node:crypto'
import { Poe2EngineError } from '../../../shared/poe2/engine'

export const MAX_POB_ENGINE_XML_BYTES = 5 * 1024 * 1024

/** Validates untrusted PoB2 XML before passing it as raw UTF-8 bytes into Lua. */
export function validateUntrustedPob2Xml(rawXml: unknown): string {
  if (typeof rawXml !== 'string') {
    throw new Poe2EngineError('INVALID_XML', 'XML invalido: esperado texto')
  }
  const trimmed = rawXml.replace(/^\uFEFF/, '').trim()
  if (!trimmed) {
    throw new Poe2EngineError('INVALID_XML', 'XML vazio')
  }
  const byteLen = Buffer.byteLength(trimmed, 'utf8')
  if (byteLen > MAX_POB_ENGINE_XML_BYTES) {
    throw new Poe2EngineError(
      'INVALID_XML',
      `XML grande demais (${byteLen} bytes > ${MAX_POB_ENGINE_XML_BYTES})`
    )
  }
  if (trimmed.includes('\0')) {
    throw new Poe2EngineError('INVALID_XML', 'XML contem byte nulo')
  }
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(trimmed)) {
    throw new Poe2EngineError('INVALID_XML', 'XML com DOCTYPE ou ENTITY recusado')
  }
  if (!/<PathOfBuilding2\b/i.test(trimmed)) {
    throw new Poe2EngineError(
      'INVALID_XML',
      'XML nao e uma build de Path of Building 2 (<PathOfBuilding2>)'
    )
  }
  return trimmed
}

export function fingerprintXml(xml: string): string {
  return createHash('sha256').update(xml).digest('hex').slice(0, 16)
}
