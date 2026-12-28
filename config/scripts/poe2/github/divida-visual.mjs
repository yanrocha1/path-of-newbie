// A dívida visual (src/renderer/src/poe2/system/debt.json) só pode diminuir: compara com a do ramo
// de destino, que num pull request é o primeiro pai do commit que o GitHub confere.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const ARQUIVO = 'src/renderer/src/poe2/system/debt.json'

/** O que subiu ou entrou, uma linha para cada. */
export function subiu(antes, agora) {
  return Object.entries(agora).flatMap(([arquivo, conta]) =>
    Object.entries(conta)
      .filter(([tipo, quantos]) => quantos > (antes[arquivo]?.[tipo] ?? 0))
      .map(
        ([tipo, quantos]) => `${arquivo}: ${tipo} de ${antes[arquivo]?.[tipo] ?? 0} para ${quantos}`
      )
  )
}

function git(...pedido) {
  return execFileSync('git', pedido, { encoding: 'utf8' })
}

if (process.argv[1]?.endsWith('divida-visual.mjs')) {
  const pai = 'HEAD^1'
  // Sem o pai aqui não há com o que comparar, e passar calado esconderia a falta dele.
  git('rev-parse', '--verify', pai)
  // Só na primeira vez: o ramo de destino ainda não tem a lista.
  const existia = git('ls-tree', '--name-only', pai, ARQUIVO).trim() !== ''
  const linhas = existia
    ? subiu(JSON.parse(git('show', `${pai}:${ARQUIVO}`)), JSON.parse(readFileSync(ARQUIVO, 'utf8')))
    : []
  if (linhas.length > 0) {
    console.error(`A dívida visual só pode diminuir. Subiu:\n${linhas.join('\n')}`)
    console.error('Use as medidas do sistema: docs/path-of-newbie/VISUAL.md')
    process.exit(1)
  }
  console.log('Dívida visual: nada subiu.')
}
