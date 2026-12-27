// Roda na agenda: pede os preços, confere e escreve saida/v1/unicos.json.
// Se algo não estiver certo, os preços e a hora que estão no ar ficam iguais, e só o `estado` muda. É ele
// que lembra, de uma hora para outra, que a fonte pediu para esperar ou proibiu.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import {
  comparar,
  conferirLiga,
  faltasDaConfiguracao,
  FORMATO,
  lerAnterior,
  lerCambio,
  lerEmpilhaveis,
  lerItens,
  NaoPublicar,
  semSaltos
} from './precos.mjs'

export const CAMINHO = 'v1/unicos.json'
const MAIOR_RESPOSTA = 5_000_000
const PAUSA_ENTRE_PEDIDOS = 5_000
/** O app 0.4.1 recusa um arquivo de mais de 512 KB: perto disso, os empilháveis ficam de fora. */
export const MAIOR_ARQUIVO = 480_000
const MINUTO = 60_000
const HORA = 60 * MINUTO
const DIA = 24 * HORA
/** Menos de uma hora, porque o GitHub atrasa a agenda e a próxima pode vir mais perto. */
const INTERVALO_MINIMO = 40 * MINUTO
/** Um "guarde por um ano" da fonte pararia a coleta sem ninguém saber. */
const MAIOR_GUARDA = DIA
/** Espera maior que esta quem decide é uma pessoa. */
const MAIOR_ESPERA = 7 * DIA
export const VELHO = 48 * HORA

/** Quanto a fonte pediu para esperar: em segundos ou numa data. Sem dizer, um dia. */
function esperaPedida(resposta, agora) {
  const pedida = resposta.headers.get('retry-after')?.trim() ?? ''
  const espera = /^\d+$/.test(pedida) ? Number(pedida) * 1000 : Date.parse(pedida) - agora
  return Number.isFinite(espera) ? Math.max(espera, INTERVALO_MINIMO) : DIA
}

/** O que a recusa muda nas próximas horas. Erro comum não muda nada: tenta de novo na hora seguinte. */
function lerRecusa(resposta, agora) {
  const { status, headers } = resposta
  if (status === 429 || (status === 503 && headers.has('retry-after'))) {
    const espera = esperaPedida(resposta, agora)
    return espera > MAIOR_ESPERA ? { parar: true } : { espera }
  }
  return { parar: status === 401 || status === 403 || status === 451 }
}

/** Um pedido, sem repetir: se falhar, a próxima tentativa é a da próxima hora, ou depois. */
export async function pedirJson(endereco, agente, buscar = fetch, agora = Date.now) {
  const { host } = new URL(endereco)
  let resposta
  try {
    resposta = await buscar(endereco, {
      headers: { 'User-Agent': agente, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    })
  } catch {
    throw new NaoPublicar(`${host} não respondeu`)
  }
  const { status, headers } = resposta
  if (status !== 200) {
    await resposta.body?.cancel()
    throw new NaoPublicar(`${host} respondeu ${status}`, {
      status,
      ...lerRecusa(resposta, agora())
    })
  }
  try {
    const partes = []
    let tamanho = 0
    for await (const parte of resposta.body) {
      tamanho += parte.length
      if (tamanho > MAIOR_RESPOSTA) {
        throw new Error('grande demais')
      }
      partes.push(parte)
    }
    const guarda = /(?:^|[\s,])max-age=(\d+)/i.exec(headers.get('cache-control') ?? '')
    return {
      corpo: JSON.parse(Buffer.concat(partes).toString('utf8')),
      guardarPor: Math.min(Number(guarda?.[1] ?? 0) * 1000, MAIOR_GUARDA)
    }
  } catch {
    throw new NaoPublicar(`${host} mandou algo que não se lê`, { estragado: true })
  }
}

/** Null só quando não há arquivo, ou quando uma pessoa passa por cima de um que se estragou. */
async function buscarAnterior(endereco, agente, buscar, liberado) {
  try {
    const { corpo } = await pedirJson(endereco, agente, buscar)
    return lerAnterior(corpo)
  } catch (erro) {
    if (erro.status === 404 || (liberado && erro.estragado)) {
      return null
    }
    throw erro
  }
}

const emTexto = (hora) => new Date(hora).toISOString()

function estadoDaFalha(erro, anterior, hora) {
  const situacao = erro.parar ? 'parado' : erro.espera ? 'esperando' : 'falhou'
  return {
    situacao,
    motivo: erro.message,
    desde: anterior.situacao === 'certo' ? emTexto(hora) : anterior.desde,
    proximaTentativa: emTexto(hora + (erro.espera ?? 0))
  }
}

/**
 * Devolve o `arquivo` a publicar, ou null se nada muda, e um `alerta` quando uma pessoa precisa saber.
 * `aMao`: uma pessoa mandou rodar, o que basta para tentar de novo depois de uma proibição.
 * `liberado`: ela também aceita publicar sem comparar.
 */
export async function coletar({
  config,
  publicado,
  aMao = false,
  liberado = false,
  buscar = fetch,
  agora = Date.now,
  pausa = PAUSA_ENTRE_PEDIDOS
}) {
  const faltas = faltasDaConfiguracao(config)
  if (faltas.length) {
    throw new NaoPublicar(`falta preencher no config.json:\n- ${faltas.join('\n- ')}`)
  }
  const agente = `PathOfNewbie-precos/${FORMATO} (contato: ${config.contato})`
  const anterior = await buscarAnterior(publicado, agente, buscar, liberado)
  const mesmaLiga = anterior?.liga === config.liga
  if (anterior) {
    const { situacao, motivo, proximaTentativa } = anterior.estado
    const parado = situacao === 'parado' && !aMao
    // O que se guardou da liga velha não segura a primeira coleta da nova; uma recusa segura.
    const cedo = agora() < Date.parse(proximaTentativa) && (mesmaLiga || situacao !== 'certo')
    if (parado || cedo) {
      const velho = agora() - Date.parse(anterior.coletadoEm) > VELHO
      const alerta = parado ? motivo : velho ? 'a última coleta boa tem mais de 48 horas' : ''
      return { arquivo: null, alerta }
    }
  }
  try {
    return await colherAgora()
  } catch (erro) {
    if (!anterior || !(erro instanceof NaoPublicar)) {
      throw erro
    }
    const estado = estadoDaFalha(erro, anterior.estado, agora())
    const { situacao, motivo } = anterior.estado
    const igual = estado.situacao === 'falhou' && situacao === 'falhou' && motivo === estado.motivo
    return { arquivo: igual ? null : { ...anterior, estado }, alerta: erro.message }
  }

  async function colherAgora() {
    if (!mesmaLiga && !liberado) {
      throw new NaoPublicar('não há preços desta liga para comparar: rode à mão com "liberar"')
    }
    const respostas = []
    let guardarPor = INTERVALO_MINIMO
    let alerta = ''
    if (config.fonte.ligas) {
      const { corpo } = await pedirJson(config.fonte.ligas.pedido, agente, buscar, agora)
      alerta = conferirLiga(corpo, config)
    }
    for (const [posicao, modelo] of config.fonte.pedidos.entries()) {
      if (posicao > 0 || config.fonte.ligas) {
        await esperar(pausa)
      }
      const endereco = modelo.replaceAll('{liga}', encodeURIComponent(config.liga))
      const { corpo, guardarPor: daFonte } = await pedirJson(endereco, agente, buscar, agora)
      respostas.push(corpo)
      guardarPor = Math.max(guardarPor, daFonte)
    }
    const lidos = lerItens(respostas, config)
    const { itens, semPreco } = liberado
      ? { itens: lidos, semPreco: [] }
      : comparar(lidos, anterior, config.limites)
    const cambio = lerCambio(respostas, config, liberado ? null : anterior.cambio)
    const extra = await colherEmpilhaveis()
    alerta ||= extra.alerta
    guardarPor = Math.max(guardarPor, extra.espera)
    const hora = agora()
    const { nome, pagina, credito } = config.fonte
    const arquivo = {
      formato: FORMATO,
      liga: config.liga,
      coletadoEm: emTexto(hora),
      // Duas horas de folga para a agenda do GitHub, que atrasa e às vezes pula uma.
      valeAte: emTexto(
        hora + Math.max(guardarPor, (config.horasEntreColetas ?? 1) * HORA) + 2 * HORA
      ),
      fonte: { nome, pagina, credito },
      ...(cambio ? { cambio } : {}),
      itens: itens.toSorted((a, b) => (a.nome + a.base < b.nome + b.base ? -1 : 1)),
      semPreco,
      ...(extra.empilhaveis ? { empilhaveis: extra.empilhaveis } : {}),
      estado: {
        situacao: 'certo',
        motivo: '',
        desde: emTexto(hora),
        proximaTentativa: emTexto(hora + guardarPor)
      }
    }
    if (Buffer.byteLength(JSON.stringify(arquivo)) > MAIOR_ARQUIVO) {
      delete arquivo.empilhaveis
      alerta ||= 'o arquivo ficou grande demais, e os empilháveis saíram dele'
    }
    return { arquivo, alerta }
  }

  /** Moedas, runas, gemas e o resto que se empilha, na mesma rodada. Nada daqui derruba os únicos: um
   *  tipo que falha fica sem preço, e uma recusa da fonte para os pedidos. */
  async function colherEmpilhaveis() {
    const { empilhaveis: pedidos } = config.fonte
    const antes = mesmaLiga ? (anterior.empilhaveis ?? null) : null
    const nada = { empilhaveis: antes, alerta: '', espera: 0 }
    if (!pedidos || (antes?.parado && !aMao)) {
      return nada
    }
    const recentes = antes && agora() - Date.parse(antes.coletadoEm) <= VELHO ? antes : null
    let moeda = null
    let precos = {}
    for (const tipo of pedidos.tipos) {
      await esperar(pausa)
      const endereco = pedidos.pedido
        .replaceAll('{liga}', encodeURIComponent(config.liga))
        .replaceAll('{tipo}', encodeURIComponent(tipo))
      try {
        const lido = lerEmpilhaveis(
          (await pedirJson(endereco, agente, buscar, agora)).corpo,
          config
        )
        moeda ??= lido?.moeda ?? null
        if (lido && lido.moeda === moeda) {
          precos = { ...precos, ...lido.precos }
        } else {
          console.warn(`Sem preço de ${tipo}: a resposta não é a esperada.`)
        }
      } catch (erro) {
        if (!(erro instanceof NaoPublicar)) {
          throw erro
        }
        if (erro.parar) {
          const vazio = { coletadoEm: emTexto(agora()), moeda: 'exalted', precos: {} }
          return {
            empilhaveis: { ...(antes ?? vazio), parado: true },
            alerta: `empilháveis: ${erro.message}`,
            espera: 0
          }
        }
        if (erro.espera) {
          return { ...nada, espera: erro.espera }
        }
        console.warn(`Sem preço de ${tipo}: ${erro.message}`)
      }
    }
    const comparaveis = recentes?.moeda === moeda ? recentes?.precos : null
    const certos = semSaltos(precos, comparaveis, config.limites.vezesQueUmPrecoPodeMudar)
    return Object.keys(certos).length
      ? { ...nada, empilhaveis: { coletadoEm: emTexto(agora()), moeda, precos: certos } }
      : nada
  }
}

/** Um gist não tem pastas: aí o endereço já é o do arquivo. */
export const enderecoDoArquivo = (raiz) => (raiz.endsWith('.json') ? raiz : `${raiz}/${CAMINHO}`)

async function rodar() {
  const pasta = import.meta.dirname
  const config = JSON.parse(readFileSync(join(pasta, 'config.json'), 'utf8'))
  const raiz = process.env.PRECOS_NO_AR?.replace(/\/+$/, '')
  if (!raiz) {
    throw new NaoPublicar('falta PRECOS_NO_AR, o endereço onde o arquivo é publicado')
  }
  const { arquivo, alerta } = await coletar({
    config,
    publicado: enderecoDoArquivo(raiz),
    aMao: process.env.PRECOS_A_MAO === 'true',
    liberado: process.env.PRECOS_LIBERAR === 'true'
  })
  const avisa = (linha) =>
    process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${linha}\n`)
  if (arquivo) {
    const destino = join(pasta, 'saida', CAMINHO)
    mkdirSync(dirname(destino), { recursive: true })
    writeFileSync(destino, JSON.stringify(arquivo))
    avisa('publicar=true')
  }
  if (alerta) {
    avisa('alerta=true')
    console.error(`Sem preços novos: ${alerta}`)
  } else if (arquivo) {
    console.log(`${arquivo.itens.length} preços, ${arquivo.semPreco.length} sem preço confiável.`)
  } else {
    console.log('Ainda não é hora de pedir de novo à fonte. O arquivo no ar continua.')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await rodar()
  } catch (erro) {
    console.error(`Nada foi publicado: ${erro.message}`)
    process.exitCode = 1
  }
}
