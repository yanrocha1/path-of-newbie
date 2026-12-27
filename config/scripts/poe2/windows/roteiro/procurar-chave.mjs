// Procura a chave falsa em tudo o que o app escreveu e na linha de comando de cada programa aberto.
//   node procurar-chave.mjs <livro.json> <título> <pasta>...
// Vale só se a procura achar primeiro uma chave deixada de propósito.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHAVE_FALSA } from './combinados.mjs'
import { abrirLivro, conferir } from './livro.mjs'

const formas = [
  Buffer.from(CHAVE_FALSA),
  Buffer.from(CHAVE_FALSA, 'utf16le'),
  Buffer.from(Buffer.from(CHAVE_FALSA).toString('base64').slice(0, -4))
]

function procurar(raiz) {
  const achados = []
  const fechados = []
  let lidos = 0
  const pastas = [raiz]
  for (const pasta of pastas) {
    let itens = []
    try {
      itens = readdirSync(pasta, { withFileTypes: true })
    } catch {
      fechados.push(pasta)
    }
    for (const item of itens) {
      const caminho = join(pasta, item.name)
      if (item.isDirectory()) {
        pastas.push(caminho)
      } else if (item.isFile()) {
        try {
          const dentro = readFileSync(caminho)
          lidos += 1
          if (formas.some((forma) => dentro.includes(forma))) {
            achados.push(caminho)
          }
        } catch {
          // Preso por outro programa ou apagado no meio.
          fechados.push(item.name)
        }
      }
    }
  }
  return { achados, fechados, lidos }
}

const comandos = () =>
  process.platform === 'win32'
    ? execFileSync(
        'powershell',
        ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object CommandLine'],
        { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
      )
    : execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' })

const [livro, titulo, ...pastas] = process.argv.slice(2)
const passo = abrirLivro(livro, async () => {})
await passo('chave', 'C3.8', titulo, async () => {
  const isca = mkdtempSync(join(tmpdir(), 'roteiro-isca-'))
  try {
    writeFileSync(join(isca, 'a.txt'), `x${CHAVE_FALSA}x`)
    writeFileSync(join(isca, 'b.txt'), Buffer.from(CHAVE_FALSA, 'utf16le'))
    conferir(
      procurar(isca).achados.length === 2,
      'a procura não acha nem a chave deixada de propósito'
    )
  } finally {
    rmSync(isca, { recursive: true, force: true })
  }
  const existem = pastas.filter((pasta) => existsSync(pasta))
  conferir(existem.length > 0, 'nenhuma das pastas do app existe')
  const vistas = existem.map(procurar)
  const achados = vistas.flatMap((vista) => vista.achados)
  const lidos = vistas.reduce((soma, vista) => soma + vista.lidos, 0)
  const fechados = vistas.flatMap((vista) => vista.fechados)
  conferir(achados.length === 0, `a chave está em ${achados.join('; ')}`)
  conferir(lidos > 0, 'nenhum arquivo do app foi lido')
  conferir(!comandos().includes(CHAVE_FALSA), 'a chave está na linha de comando de um programa')
  return `${lidos} arquivos sem a chave${fechados.length > 0 ? `; não abriram: ${fechados.slice(0, 6).join(', ')}` : ''}`
})
