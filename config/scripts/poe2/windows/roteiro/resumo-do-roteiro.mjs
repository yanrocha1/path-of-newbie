// Junta os livros da prova num resumo em português.
//   node resumo-do-roteiro.mjs <livro.json>...
// Sai com 1 quando algo falhou, quando um livro não existe ou quando uma parte parou no meio. "Não deu"
// não derruba a rodada. PARTES traz o fim de cada parte da rodada, como o GitHub o conta (needs).
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const livros = process.argv.slice(2)
const faltam = livros.filter((livro) => !existsSync(livro))
const passos = livros
  .filter((livro) => existsSync(livro))
  .flatMap((livro) => JSON.parse(readFileSync(livro, 'utf8')))
const quantos = (resultado) => passos.filter((passo) => passo.resultado === resultado).length
const paradas = Object.entries(JSON.parse(process.env.PARTES ?? '{}')).filter(
  ([, { result }]) => result !== 'success'
)
const COMO = { failure: 'falhou', cancelled: 'foi cancelada', skipped: 'nem começou' }
const celula = (texto) => String(texto).replaceAll('|', '\\|').replaceAll('<', '&lt;')
const MARCA = { passou: '✅ passou', falhou: '❌ falhou', 'não deu': '⚪ não deu' }

const linhas = [
  '## Prova no Windows',
  '',
  `**${quantos('passou')} passaram, ${quantos('falhou')} falharam, ${quantos('não deu')} não deram.**`,
  '',
  ...paradas.map(([parte, { result }]) => `- ❌ A parte **${parte}** ${COMO[result] ?? result}.`),
  ...faltam.map(
    (livro) => `- ❌ Uma parte não deixou resultado: \`${livro}\`. Veja o registro dela.`
  ),
  '',
  '| Resultado | Roteiro | Passo | Detalhe |',
  '| --- | --- | --- | --- |',
  ...passos
    .toSorted((a, b) => Number(b.resultado === 'falhou') - Number(a.resultado === 'falhou'))
    .map(
      ({ resultado, roteiro, titulo, detalhe }) =>
        `| ${MARCA[resultado]} | ${roteiro} | ${celula(titulo)} | ${celula(detalhe)} |`
    ),
  ''
].join('\n')
console.log(linhas)
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, linhas)
}
process.exitCode =
  quantos('falhou') > 0 || faltam.length > 0 || paradas.length > 0 || passos.length === 0 ? 1 : 0
