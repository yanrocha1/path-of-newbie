import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/** Só o nome que o mkdtemp dá às pastas da medida. */
const NOSSA = /^poe2-medir-[A-Za-z0-9]{6}$/

/** Apaga as pastas de medidas que caíram no meio. Com outra medida andando, não apaga nenhuma. */
export function apagarSobras(onde, minha, todos) {
  const outra = todos.some(
    ({ pid, nome, argumentos }) =>
      pid !== process.pid && /^node(\.exe)?$/i.test(nome) && /\bmedir\.mjs\b/.test(argumentos)
  )
  if (outra) {
    return
  }
  for (const um of readdirSync(onde, { withFileTypes: true })) {
    const pasta = join(onde, um.name)
    if (!um.isDirectory() || !NOSSA.test(um.name) || pasta === minha) {
      continue
    }
    try {
      rmSync(pasta, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
      console.log(`Apaguei a sobra de uma medida que caiu: ${pasta}`)
    } catch (erro) {
      console.error(`Não consegui apagar a sobra ${pasta}: ${erro.message}`)
    }
  }
}
