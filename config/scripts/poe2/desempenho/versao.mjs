import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const RAIZ = resolve(import.meta.dirname, '../../../..')

/** A versão de quem foi medido: o app instalado traz a dele, e não é a desta cópia. */
export function versaoMedida(programa) {
  const arquivo = programa
    ? join(dirname(programa), 'resources/app.asar.unpacked/out/package.json')
    : join(RAIZ, 'src/shared/poe2/app-identity.json')
  try {
    return { versao: JSON.parse(readFileSync(arquivo, 'utf8')).version, instalado: !!programa }
  } catch {
    return { versao: 'desconhecida', instalado: !!programa }
  }
}
