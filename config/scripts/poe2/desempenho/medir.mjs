#!/usr/bin/env node
// Mede a memória e a velocidade do app, do mesmo jeito em qualquer PC. Leva cerca de um minuto.
//   node medir.mjs [--app=<programa instalado>] [--fundo=<minutos>] [--saida=<arquivo.json>]
//   node medir.mjs --conferir   só diz se o jogo ou o app estão abertos
//   node medir.mjs --comparar <antes.json> <depois.json>
// Sem --app, abre o app montado em `out`. Usa sempre uma pasta de dados nova, com uma pessoa inventada:
// a build, as conversas e as contas de quem mede não são lidas. O site de trocas fica desligado.
// --fundo troca a espera curta com o app minimizado pela longa: --fundo=10 é a medida de dez minutos.
import { spawn, spawnSync } from 'node:child_process'
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as espera } from 'node:timers/promises'
import { windowOfApp } from '../windows/janela-do-app.mjs'
import { ambienteDaPessoa } from './ambiente.mjs'
import { itemDeProva } from './itens-de-prova.mjs'
import { abrirSistema, fecharMeus, quemAtrapalha } from './sistema.mjs'
import { apagarSobras } from './sobras.mjs'
import { mostrar, comparar } from './tabela.mjs'
import { versaoMedida } from './versao.mjs'

const RAIZ = resolve(import.meta.dirname, '../../../..')
const argumentos = process.argv.slice(2)
if (argumentos[0] === '--comparar') {
  const [antes, depois] = argumentos.slice(1).map((um) => JSON.parse(readFileSync(um, 'utf8')))
  console.log(comparar(antes, depois))
  process.exit(0)
}
const opcao = (nome) =>
  argumentos.find((um) => um.startsWith(`--${nome}=`))?.slice(nome.length + 3) ?? null
const COPIAS = 30
const FUNDO_CURTO_MS = 12_000
const fundoMs = opcao('fundo') ? Number(opcao('fundo')) * 60_000 : FUNDO_CURTO_MS
if (!(fundoMs > 0)) {
  throw new Error('--fundo pede um número de minutos')
}

const pasta = mkdtempSync(join(tmpdir(), 'poe2-medir-'))
const dados = join(pasta, 'dados')
const sistema = abrirSistema(pasta)
const ditoPeloApp = join(pasta, 'dito.txt')
let app = null

function portaLivre() {
  return new Promise((achou, falhou) => {
    const servidor = createServer()
    servidor.once('error', falhou)
    servidor.listen(0, '127.0.0.1', () => {
      const { port } = servidor.address()
      servidor.close(() => achou(port))
    })
  })
}

async function abrir(porta) {
  await recusarSeAberto()
  const instalado = opcao('app')
  const programa = instalado ?? createRequire(join(RAIZ, 'package.json'))('electron')
  const dito = openSync(ditoPeloApp, 'w')
  const abertoEm = Date.now()
  app = spawn(
    programa,
    [
      ...(instalado ? [] : [...sistema.abrirCom, RAIZ]),
      `--user-data-dir=${dados}`,
      `--remote-debugging-port=${porta}`,
      // Fora do monitor, o Windows pararia de desenhar a janela.
      '--disable-features=CalculateNativeWinOcclusion',
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])
    ],
    {
      env: {
        ...ambienteDaPessoa(process.env, { pasta, daPessoa: homedir() }),
        ...sistema.ambiente
      },
      stdio: ['ignore', dito, dito],
      cwd: instalado ? dirname(instalado) : RAIZ
    }
  )
  await new Promise((abriu, falhou) => app.once('spawn', abriu).once('error', falhou))
  closeSync(dito)
  await sistema.guardarJanela(app.pid)
  return abertoEm
}

/** Fica pronto quando a tela muda e o navegador já pintou o quadro dela. */
const NA_TELA = `
  const pintou = () => new Promise((fim) => requestAnimationFrame(() => setTimeout(fim)))
  const abas = () => [...document.querySelectorAll('.shell-top nav button, .shell-top [data-tab]')]
`

/** O processador que cada processo gastou entre as duas leituras, repartido por `partes`. */
function gasto(antes, depois, partes) {
  const era = new Map(antes.map(({ pid, cpuMs }) => [pid, cpuMs]))
  return depois.map(({ pid, papel, cpuMs }) => ({
    papel,
    valor: (cpuMs - (era.get(pid) ?? 0)) / partes
  }))
}

async function medir() {
  const perfil = spawnSync(
    process.execPath,
    [join(import.meta.dirname, '../windows/roteiro/perfil-de-exemplo.mjs'), '0.8.0', dados],
    { encoding: 'utf8' }
  )
  if (perfil.status !== 0) {
    throw new Error(perfil.stderr)
  }
  writeFileSync(join(dados, 'poe2-trade-site.json'), '{"on":false}')
  writeFileSync(join(dados, 'poe2-copied-item.json'), '{"on":true}')

  const porta = await portaLivre()
  const abertoEm = await abrir(porta)
  const leituras = []
  let naJanela = null
  const ler = async (quando) => {
    const processos = await sistema.processos(app.pid)
    const { usedSize } = await naJanela.command('Runtime.getHeapUsage')
    const { nodes } = await naJanela.command('Memory.getDOMCounters')
    leituras.push({ quando, processos, telaJsMB: usedSize / 1024 / 1024, nos: nodes })
    return processos
  }
  try {
    naJanela = await windowOfApp(porta)
    const abriu = await naJanela(`
      ${NA_TELA}
      const primeira = () => performance.getEntriesByName('first-contentful-paint')[0]
      while (!primeira()) await wait(20)
      const janela = performance.timeOrigin + primeira().startTime
      // Os números, ou a frase no lugar deles onde o motor não existe.
      while (!document.querySelector('.pl-numbers')) await wait(20)
      await pintou()
      const tela = Date.now()
      const comNumero = () => /\\d/.test(document.querySelector('.pl-numbers')?.innerText ?? '')
      for (let vez = 0; vez < 100 && !comNumero(); vez += 1) await wait(100)
      return { janela, tela, numeros: comNumero() ? Date.now() : null }
    `)
    const desde = (quando) => (quando === null ? null : Math.round(quando - abertoEm))
    await espera(5000)
    await ler('parado, na Jogando')

    const trocas = await trocarAbas(naJanela, ler)
    const antesDeCopiar = await sistema.processos(app.pid)
    const copias = await copiarItens(naJanela)
    const cpuDasCopias = gasto(antesDeCopiar, await sistema.processos(app.pid), COPIAS)
    await ler(`depois de ${COPIAS} cópias`)
    await naJanela.command('HeapProfiler.collectGarbage')
    await ler('depois de limpar a memória da tela')

    await sistema.minimizar(app.pid)
    await espera(3000)
    const escondida = await naJanela('return document.visibilityState === "hidden"')
    const antes = await sistema.processos(app.pid)
    const inicio = Date.now()
    await espera(fundoMs)
    const durou = Date.now() - inicio
    const depois = await ler(`em segundo plano por ${opcao('fundo') ?? '0,2'} min`)
    return {
      ...versaoMedida(opcao('app')),
      sistema: process.platform,
      abertura: {
        janelaMs: desde(abriu.janela),
        telaMs: desde(abriu.tela),
        numerosMs: desde(abriu.numeros)
      },
      leituras,
      trocas,
      copias,
      // Quantas vezes a janela foi vista num monitor ou com o foco: o certo é zero.
      janela: await sistema.janela(),
      // Milissegundos de processador por item copiado.
      cpuDasCopias,
      fundo: {
        escondida,
        // De um núcleo só: 100 é um núcleo inteiro ocupado.
        cpuPorCento: gasto(antes, depois, durou / 100)
      }
    }
  } finally {
    naJanela?.close()
  }
}

async function trocarAbas(naJanela, ler) {
  const nomes = await naJanela(
    `${NA_TELA} return abas().map((aba) => aba.innerText.trim() || aba.ariaLabel)`
  )
  const trocar = (qual) =>
    naJanela(`
      ${NA_TELA}
      const antes = document.querySelector('main > .content')
      const comeco = performance.now()
      abas()[${qual}].click()
      while (document.querySelector('main > .content') === antes && performance.now() - comeco < 5000)
        await pintou()
      await pintou()
      return performance.now() - comeco
    `)
  const trocas = nomes.map((nome) => ({ nome, primeira: 0, depois: [] }))
  // A primeira já está aberta: ela é medida na volta.
  for (let qual = 1; qual < nomes.length; qual += 1) {
    trocas[qual].primeira = await trocar(qual)
    await espera(500)
    await ler(`aberta ${nomes[qual]}`)
  }
  for (let volta = 0; volta < 3; volta += 1) {
    for (let qual = 0; qual < nomes.length; qual += 1) {
      trocas[qual].depois.push(await trocar(qual))
      await espera(150)
    }
  }
  await trocar(0)
  await espera(500)
  await ler('de volta à Jogando')
  return trocas
}

async function copiarItens(naJanela) {
  await naJanela(`
    window.medidas = new Map()
    window.pararDeMedir = window.api.poe2CopiedItem.onChanged(({ card }) => {
      if (!card) return
      const vista = window.medidas.get(card.head.name) ?? { cartao: Date.now(), resposta: null }
      if (card.result && !vista.resposta) vista.resposta = Date.now()
      window.medidas.set(card.head.name, vista)
    })
  `)
  const pedidas = []
  for (let vez = 0; vez < COPIAS; vez += 1) {
    const { nome, texto } = itemDeProva(vez)
    pedidas.push({ nome, em: await sistema.copiar(texto) })
    // Espera a resposta, como quem lê antes de copiar outro.
    await naJanela(`
      for (let vez = 0; vez < 150 && !window.medidas.get(${JSON.stringify(nome)})?.resposta; vez += 1) await wait(20)
    `)
    // O app olha a área de transferência de tempo em tempo: cada cópia cai num ponto diferente da espera.
    await espera(150 + ((vez * 110) % 300))
  }
  const vistas = await naJanela('window.pararDeMedir(); return [...window.medidas]')
  const porNome = new Map(vistas)
  return pedidas.map(({ nome, em }) => {
    const vista = porNome.get(nome)
    return {
      cartaoMs: vista ? vista.cartao - em : null,
      respostaMs: vista?.resposta ? vista.resposta - em : null
    }
  })
}

async function recusarSeAberto() {
  const todos = await sistema.todos()
  const abertos = quemAtrapalha(todos)
  if (abertos.length > 0) {
    throw new Error(`Feche ${abertos.join(' e ')} e rode de novo. Nada foi aberto nem medido.`)
  }
  apagarSobras(tmpdir(), pasta, todos)
}

/** Uma limpeza que falha não esconde o motivo de a medida ter parado, nem impede a seguinte. */
async function limpar() {
  const passos = [
    () => app && fecharMeus(sistema, app),
    () => sistema.fechar(),
    // É a pasta criada acima, só com a pessoa inventada.
    () => rmSync(pasta, { recursive: true, force: true, maxRetries: 20, retryDelay: 300 })
  ]
  for (const passo of passos) {
    try {
      await passo()
    } catch (erro) {
      console.error(`A limpeza falhou: ${erro.message}`)
    }
  }
}

const interrompida = new Promise((_, falhou) => {
  for (const sinal of ['SIGINT', 'SIGBREAK', 'SIGTERM']) {
    process.once(sinal, () => falhou(new Error('A medida foi interrompida.')))
  }
})

try {
  if (argumentos.includes('--conferir')) {
    await recusarSeAberto()
  } else {
    const medida = await Promise.race([medir(), interrompida])
    const saida = opcao('saida')
    if (saida) {
      mkdirSync(dirname(resolve(saida)), { recursive: true })
      writeFileSync(saida, `${JSON.stringify(medida, null, 1)}\n`)
    }
    console.log(mostrar(medida))
  }
} catch (erro) {
  console.error(erro.message)
  if (existsSync(ditoPeloApp)) {
    const linhas = readFileSync(ditoPeloApp, 'utf8').trim().split('\n')
    console.error(`O que o app disse por último:\n${linhas.slice(-15).join('\n')}`)
  }
  process.exitCode = 1
} finally {
  await limpar()
}
process.exit()
