#!/usr/bin/env node
// O que a medida faz no disco: confere e avisa antes de gravar, e no fim diz o que ficou.
//   node disco.mjs conferir            só mede o app instalado
//   node disco.mjs conferir montar     monta esta cópia, sem baixar
//   node disco.mjs conferir preparar   baixa o que falta e monta
//   node disco.mjs atalhos              só recusa pasta que leva para fora do projeto
//   node disco.mjs ficou
import { existsSync, lstatSync, readdirSync, readlinkSync, realpathSync, statfsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, win32 } from 'node:path'

const RAIZ = resolve(import.meta.dirname, '../../../..')
const NOSSA = join(RAIZ, '.path-of-newbie')
const GB = 1024 ** 3
/** Livre no disco antes de começar, com folga. */
const PRECISA = { medir: 0.1 * GB, montar: 1 * GB, preparar: 5 * GB }
const OCUPA = { montar: 'uns 0,2 GB', preparar: 'uns 2,5 GB' }

const emGB = (bytes) => `${(bytes / GB).toFixed(1).replace('.', ',')} GB`

/** Por que não começar, ou null. `windows`: a raiz do disco do Windows, ou null fora dele. */
export function porQueParar({ windows, lugares, livre, precisa }) {
  const la = lugares.find(
    ({ onde }) => windows && win32.parse(onde).root.toLowerCase() === windows.toLowerCase()
  )
  if (la) {
    return `${la.nome} está no disco do Windows: ${la.onde}\nEste roteiro não grava lá. Ponha a cópia do projeto em outro disco, como D:\\path-of-newbie, e rode de novo.`
  }
  return livre < precisa
    ? `O disco tem ${emGB(livre)} livres e precisa de ${emGB(precisa)}. Libere espaço e rode de novo.`
    : null
}

/** O que o preparo e a montagem gravam, e o que as linhas do fim apagam. */
function gravadas(raiz) {
  const nativas = readdirSync(join(raiz, 'native')).flatMap((um) =>
    ['build', 'node_modules'].map((dela) => join(raiz, 'native', um, dela))
  )
  const interno = join(raiz, 'src', 'packages', 'process-host')
  return [
    join(raiz, 'node_modules'),
    join(raiz, 'out'),
    ...['cache', 'tmp', 'bin'].map((um) => join(raiz, '.path-of-newbie', um)),
    join(interno, 'dist'),
    join(interno, 'node_modules'),
    ...nativas
  ]
}
const nossas = (raiz) => {
  const nossa = join(raiz, '.path-of-newbie')
  return [nossa, ...['medidas', 'cache', 'tmp', 'bin'].map((um) => join(nossa, um))]
}

/** A primeira das pastas que é atalho para fora do projeto, e para onde leva; null se nenhuma é. */
export function atalhoParaFora(raiz, pastas) {
  const real = realpathSync.native(raiz)
  for (const pasta of pastas) {
    if (!lstatSync(pasta, { throwIfNoEntry: false })) {
      continue
    }
    // Um atalho para uma pasta que sumiu também não serve: gravar nele a criaria lá.
    const la = existsSync(pasta) ? realpathSync.native(pasta) : readlinkSync(pasta)
    const resto = relative(real, resolve(dirname(pasta), la))
    if (resto.startsWith('..') || isAbsolute(resto)) {
      return { pasta, la }
    }
  }
  return null
}

/** Uma linha para colar no PowerShell, ou null se o cmd trocaria o caminho: com % ele põe outra coisa ali.
 *  Entre aspas simples, o caminho chega inteiro ao cmd. O PowerShell também toma as curvas por simples. */
export const linhaDeApagar = (pasta, como = '/s /q ') =>
  pasta.includes('%')
    ? null
    : `cmd /c 'rmdir ${como}"${pasta.replace(/['\u2018-\u201b]/g, '$&$&')}"'`

function recusarAtalho(pastas) {
  const achado = atalhoParaFora(RAIZ, pastas)
  if (!achado) {
    return false
  }
  const { pasta, la } = achado
  const linha = linhaDeApagar(pasta, '')
  console.error(
    [
      `Esta pasta é um atalho para fora do projeto: ${pasta}`,
      `Ele leva a: ${la}`,
      'Este roteiro mexeria naquela pasta. Tire só o atalho e rode de novo. A pasta para onde ele leva fica igual.',
      ...(linha ? ['Cole no PowerShell:', `  ${linha}`] : []),
      'Nada foi baixado nem gravado.'
    ].join('\n')
  )
  process.exitCode = 1
  return true
}

const existente = (um) => (existsSync(um) ? um : existente(dirname(um)))
/** Onde fica de verdade, seguindo atalhos de pasta e letras de disco emprestadas. */
function deVerdade(um) {
  const ate = existente(um)
  return join(realpathSync.native(ate), um.slice(ate.length))
}

function conferir(modo) {
  if (recusarAtalho([...nossas(RAIZ), ...(modo === 'medir' ? [] : gravadas(RAIZ))])) {
    return
  }
  const lugares = [
    ['A pasta do projeto', RAIZ],
    ['A pasta temporária', tmpdir()],
    ['A pasta dos resultados', join(NOSSA, 'medidas')],
    ['A pasta do que é baixado', join(NOSSA, 'cache')],
    ['A pasta das dependências', join(RAIZ, 'node_modules')],
    ['A pasta do app montado', join(RAIZ, 'out')]
  ].map(([nome, um]) => ({ nome, onde: deVerdade(um) }))
  const livre = Math.min(
    ...lugares.map(({ onde }) => {
      const { bavail, bsize } = statfsSync(existente(onde))
      return bavail * bsize
    })
  )
  const motivo = porQueParar({
    windows:
      process.platform === 'win32'
        ? win32.parse(realpathSync.native(process.env.SystemRoot)).root
        : null,
    lugares,
    livre,
    precisa: PRECISA[modo]
  })
  if (motivo) {
    console.error(`${motivo}\nNada foi baixado nem gravado.`)
    process.exitCode = 1
    return
  }
  if (modo === 'medir') {
    return
  }
  const baixa = [
    '  Baixa, se ainda não estiver aqui:',
    '    as dependências do projeto e o pnpm, de registry.npmjs.org',
    '    o Electron, de github.com',
    '    os cabeçalhos do Electron, de electronjs.org, só se precisar compilar as partes nativas'
  ]
  const guarda = [
    ...(modo === 'preparar' ? [join(RAIZ, 'node_modules'), join(NOSSA, 'cache')] : []),
    join(RAIZ, 'out'),
    tmpdir()
  ]
  console.log(
    [
      'Antes de começar, o que este roteiro faz no disco:',
      ...(modo === 'preparar' ? baixa : ['  Não baixa nada.']),
      '  Guarda em:',
      ...guarda.map((um) => `    ${um}`),
      `  Ocupa ${OCUPA[modo]} no total. O disco tem ${emGB(livre)} livres.`,
      '  No fim, diz o que ficou e como apagar.',
      ''
    ].join('\n')
  )
}

/** Cada arquivo uma vez só: o pnpm dá dois nomes ao mesmo arquivo. */
function tamanho(pastas) {
  const vistos = new Set()
  let total = 0
  const somar = (pasta) => {
    for (const um of readdirSync(pasta, { withFileTypes: true })) {
      const onde = join(pasta, um.name)
      if (um.isDirectory()) {
        somar(onde)
      } else if (um.isFile()) {
        const { ino, size, nlink } = lstatSync(onde, { bigint: true })
        if (nlink === 1n || !vistos.has(ino)) {
          total += Number(size)
        }
        if (nlink > 1n) {
          vistos.add(ino)
        }
      }
    }
  }
  pastas.forEach(somar)
  return total
}

function ficou() {
  const pastas = gravadas(RAIZ).filter((um) => existsSync(um))
  const linhas = pastas.map((um) => linhaDeApagar(um))
  const temLinhas = linhas.every((um) => um !== null)
  console.log(
    [
      '',
      `Ficou na pasta do projeto: ${emGB(tamanho(pastas))}, para a próxima vez ser rápida.`,
      temLinhas
        ? 'Para apagar, feche o app e cole no PowerShell:'
        : 'Para apagar, feche o app e apague estas pastas:',
      ...(temLinhas ? linhas : pastas).map((um) => `  ${um}`),
      `Os resultados ficam em ${join(NOSSA, 'medidas')} e quase não ocupam.`
    ].join('\n')
  )
}

if (basename(process.argv[1] ?? '') === 'disco.mjs') {
  const [pedido, modo = 'medir'] = process.argv.slice(2)
  if (pedido === 'ficou') {
    ficou()
  } else if (pedido === 'atalhos') {
    recusarAtalho([...nossas(RAIZ), ...gravadas(RAIZ)])
  } else if (pedido === 'conferir' && Object.hasOwn(PRECISA, modo)) {
    conferir(modo)
  } else {
    throw new Error(
      'Use: disco.mjs conferir [montar|preparar], disco.mjs atalhos ou disco.mjs ficou'
    )
  }
}
