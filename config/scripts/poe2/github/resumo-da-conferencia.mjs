// Junta o que cada parte da rotina "Conferir" guardou e escreve em português o que falhou.
//   node resumo-da-conferencia.mjs <pasta dos resultados>
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'

const pasta = process.argv[2] ?? 'resultados'
const PARTES = { Ubuntu: 4, Windows: 6 }
const CODIGO = {
  tipos: 'Tipos',
  lint: 'Lint',
  formatacao: 'Formatação',
  precos: 'Coleta de preços'
}
const semCor = (texto) => stripVTControlCharacters(texto)
const ler = (nome) => {
  const arquivo = path.join(pasta, nome)
  return existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : null
}
const linhas = []
const detalhes = []
let falhou = false
const parte = (nome, estado, nota) => {
  falhou ||= estado !== 'passou'
  linhas.push(`| ${nome} | ${estado === 'passou' ? '✅ passou' : `❌ ${estado}`} | ${nota} |`)
}
const bloco = (titulo, texto) => detalhes.push(`### ${titulo}`, '', '````text', texto, '````', '')

for (const [arquivo, nome] of Object.entries(CODIGO)) {
  const texto = ler(`${arquivo}.txt`)
  const codigo = ler(`${arquivo}.codigo`)
  if (texto === null || codigo === null) {
    parte(nome, 'não terminou', 'A parte parou antes de conferir. Abra o registro dela.')
    continue
  }
  const limpo = semCor(texto).trim()
  const passou = codigo.trim() === '0'
  parte(nome, passou ? 'passou' : 'falhou', '')
  if (!passou) {
    bloco(nome, limpo.split('\n').slice(-60).join('\n').slice(-6000))
  }
}

for (const [sistema, total] of Object.entries(PARTES)) {
  const conta = { passaram: 0, falharam: 0, pulados: 0 }
  const faltando = []
  const falhas = []
  for (let n = 1; n <= total; n++) {
    const texto = ler(`testes-${sistema}-${n}.json`)
    if (texto === null) {
      faltando.push(n)
      continue
    }
    const relato = JSON.parse(texto)
    conta.passaram += relato.numPassedTests
    conta.falharam += relato.numFailedTests
    conta.pulados += relato.numPendingTests
    // Um erro solto, fora de um teste, derruba a parte sem nenhum teste com falha.
    if (!relato.success && !relato.testResults.some((arquivo) => arquivo.status === 'failed')) {
      falhas.push(`parte ${n}: erro fora dos testes, veja o registro dela`)
    }
    for (const arquivo of relato.testResults.filter(({ status }) => status === 'failed')) {
      const nome = arquivo.name.replaceAll('\\', '/').replace(/^.*?\/(?=(src|config|tests)\/)/, '')
      const testes = arquivo.assertionResults.filter(({ status }) => status === 'failed')
      const motivo = (texto) =>
        semCor(texto ?? '')
          .split('\n')[0]
          .slice(0, 200)
      falhas.push(
        ...(testes.length === 0
          ? [`${nome}\n    não abriu: ${motivo(arquivo.message)}`]
          : testes.map((t) => `${nome}\n    ${t.fullName}\n    ${motivo(t.failureMessages[0])}`))
      )
    }
  }
  const nota = `${conta.passaram} passaram, ${conta.falharam} falharam, ${conta.pulados} não são deste sistema ou estão desligados`
  if (falhas.length > 0) {
    parte(`Testes no ${sistema}`, 'falhou', nota)
    bloco(`Testes no ${sistema}`, falhas.slice(0, 80).join('\n'))
  } else if (faltando.length === 0) {
    parte(`Testes no ${sistema}`, 'passou', nota)
  }
  if (faltando.length > 0) {
    parte(
      `Testes no ${sistema}`,
      'não terminou',
      `Sem resultado: parte ${faltando.join(', ')} de ${total}`
    )
  }
}

// A palavra final é do GitHub: uma parte vermelha nunca vira verde aqui por falta de texto.
for (const [nome, resultado] of [
  ['Tipos, lint e formatação', process.env.CODIGO],
  ['Testes', process.env.TESTES]
]) {
  if (!falhou && resultado !== undefined && resultado !== 'success') {
    parte(nome, 'falhou', `O GitHub marcou esta parte como "${resultado}". Abra o registro dela.`)
  }
}

const texto = [
  `## ${falhou ? '❌ Tem coisa para arrumar' : '✅ Tudo certo'}`,
  '',
  '| Parte | Resultado | Detalhe |',
  '| --- | --- | --- |',
  ...linhas,
  '',
  ...detalhes
].join('\n')
console.log(texto)
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`)
}
process.exitCode = falhou ? 1 : 0
