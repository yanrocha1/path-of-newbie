// O livro da prova: cada passo vira uma linha com passou, falhou ou não deu, e um passo que falha não
// segura os outros. O PowerShell também anota nele:
//   node livro.mjs <livro.json> <roteiro> <título> <passou|falhou|não deu> [detalhe]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { CHAVE_FALSA } from './combinados.mjs'

const RESULTADOS = ['passou', 'falhou', 'não deu']
const PACIENCIA_MS = 6 * 60_000

/** O passo não pôde ser feito aqui: não diz nada do app. */
export class NaoDeu extends Error {}

export const conferir = (certo, texto) => {
  if (!certo) {
    throw new Error(texto)
  }
}

function anotar(livro, passo) {
  const passos = existsSync(livro) ? JSON.parse(readFileSync(livro, 'utf8')) : []
  const detalhe = String(passo.detalhe ?? '')
    .replaceAll(CHAVE_FALSA, '(a chave falsa)')
    .replaceAll(/\s+/g, ' ')
    .slice(0, 400)
  mkdirSync(dirname(livro), { recursive: true })
  writeFileSync(livro, JSON.stringify([...passos, { ...passo, detalhe }], null, 2))
  console.log(`${passo.resultado.padEnd(7)} ${passo.roteiro} ${passo.titulo}: ${detalhe}`)
}

/** `depois` deixa a tela limpa para o passo seguinte, com qualquer resultado. */
export function abrirLivro(livro, depois) {
  const deram = new Set()
  /** `precisa` são os passos sem os quais este não tem o que provar. */
  return async function passo(id, roteiro, titulo, fazer, precisa = []) {
    let resultado = 'passou'
    let detalhe
    try {
      const falta = precisa.find((outro) => !deram.has(outro))
      if (falta) {
        throw new NaoDeu(`precisa do passo "${falta}", que não passou`)
      }
      detalhe = await Promise.race([
        fazer(),
        wait(PACIENCIA_MS, null, { ref: false }).then(() => {
          throw new Error('não terminou em 6 minutos')
        })
      ])
      deram.add(id)
    } catch (erro) {
      resultado = erro instanceof NaoDeu ? 'não deu' : 'falhou'
      detalhe = erro.message.split('\n    at ')[0]
    }
    anotar(livro, { roteiro, titulo, resultado, detalhe })
    await depois(id, resultado).catch((erro) =>
      console.log(`      a tela não ficou limpa: ${erro.message}`)
    )
  }
}

if (import.meta.main) {
  const [livro, roteiro, titulo, resultado, detalhe] = process.argv.slice(2)
  if (!RESULTADOS.includes(resultado)) {
    throw new Error(`resultado desconhecido: ${resultado}`)
  }
  anotar(livro, { roteiro, titulo, resultado, detalhe })
}
