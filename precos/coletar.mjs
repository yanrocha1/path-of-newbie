// Roda na agenda: pede os preços, confere e escreve saida/unicos.json.
// Se algo não estiver certo, os preços e a hora que estão no ar ficam iguais, e só o `estado` muda. É ele
// que lembra, de uma rodada para outra, que a fonte pediu para esperar ou proibiu.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import {
  comparar,
  conferirLiga,
  emTexto,
  faltasDaConfiguracao,
  FORMATO,
  lerAnterior,
  lerCambio,
  lerEmpilhaveis,
  lerItens,
  NaoPublicar,
  semSaltos
} from './precos.mjs'

/** O que está no ar, lido do ramo por `ramo.mjs`, e o que vai para lá. */
export const NO_AR = 'saida/no-ar.json'
export const NOVO = 'saida/unicos.json'
const MAIOR_RESPOSTA = 5_000_000
const PAUSA_ENTRE_PEDIDOS = 5_000
/** O app 0.4.1 recusa um arquivo de mais de 512 KB: perto disso, os empilháveis ficam de fora. */
export const MAIOR_ARQUIVO = 480_000
const MINUTO = 60_000
const HORA = 60 * MINUTO
const DIA = 24 * HORA
/** Menos que a meia hora da agenda, porque o GitHub atrasa uma e a próxima pode vir mais perto. A fonte pede
 *  10 minutos. */
const INTERVALO_MINIMO = 20 * MINUTO
/** Quando a fonte recusa, espera pelo menos isto. */
const MENOR_ESPERA = 40 * MINUTO
/** Um "guarde por um ano" da fonte pararia a coleta sem ninguém saber. */
const MAIOR_GUARDA = DIA
/** Espera maior que esta quem decide é uma pessoa. */
const MAIOR_ESPERA = 7 * DIA
export const VELHO = 48 * HORA
/** Uma falha sozinha quase sempre se resolve na rodada seguinte. */
const SEGUIDAS_PARA_AVISAR = 3
/** Enquanto não se resolve, um e-mail a cada tanto, e não um por rodada. */
const ENTRE_AVISOS = 12 * HORA

/** Quanto a fonte pediu para esperar: em segundos ou numa data. Sem dizer, um dia. */
function esperaPedida(resposta, agora) {
  const pedida = resposta.headers.get('retry-after')?.trim() ?? ''
  const espera = /^\d+$/.test(pedida) ? Number(pedida) * 1000 : Date.parse(pedida) - agora
  return Number.isFinite(espera) ? Math.max(espera, MENOR_ESPERA) : DIA
}

/** O que a recusa muda nas próximas horas. Erro comum só espera o intervalo mínimo. */
function lerRecusa(resposta, agora) {
  const { status, headers } = resposta
  if (status === 429 || (status === 503 && headers.has('retry-after'))) {
    const espera = esperaPedida(resposta, agora)
    return espera > MAIOR_ESPERA ? { parar: true } : { espera }
  }
  return { parar: status === 401 || status === 403 || status === 451 }
}

/** Um pedido, sem repetir: se falhar, a próxima tentativa é a da próxima rodada, ou depois. */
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

function estadoDaFalha(erro, anterior, hora) {
  const situacao = erro.parar ? 'parado' : erro.espera ? 'esperando' : 'falhou'
  const espera = erro.espera ?? (erro.parar ? 0 : INTERVALO_MINIMO)
  return {
    situacao,
    motivo: erro.message,
    desde: anterior.situacao === 'certo' ? emTexto(hora) : anterior.desde,
    proximaTentativa: emTexto(hora + espera)
  }
}

/** Com o que se compara. O arquivo de antes desta regra ainda não tem a sua: é ele mesmo. */
const referenciaDe = ({ referencia, coletadoEm, itens, semPreco, cambio, empilhaveis }) =>
  referencia ?? { coletadoEm, itens, semPreco, cambio, empilhaveis }

/** Anota no `estado` quantas rodadas seguidas tiveram um `alerta`, e diz se é hora de mandar e-mail. */
function comAviso({ arquivo, alerta, urgente = false }, anterior, hora) {
  const base = arquivo ?? anterior
  if (!alerta || !base) {
    return { arquivo, alerta, avisar: Boolean(alerta) }
  }
  const { seguidas = 0, avisadoEm } = anterior?.estado ?? {}
  const agoraSao = seguidas + 1
  const avisouFazPouco = avisadoEm && hora - Date.parse(avisadoEm) < ENTRE_AVISOS
  const avisar = (urgente || agoraSao >= SEGUIDAS_PARA_AVISAR) && !avisouFazPouco
  const quando = avisar ? emTexto(hora) : avisadoEm
  const estado = { ...base.estado, seguidas: agoraSao, ...(quando && { avisadoEm: quando }) }
  return { arquivo: { ...base, estado }, alerta, avisar }
}

/**
 * Devolve o `arquivo` a publicar, ou null se nada muda, um `alerta` com o que não deu certo, e `avisar`
 * quando uma pessoa precisa saber dele.
 * `antigo`: de onde vem o arquivo com que comparar na primeira vez, sem nenhum em `publicado`.
 * `aMao`: uma pessoa mandou rodar, o que basta para tentar de novo depois de uma proibição.
 * `liberado`: ela também aceita publicar sem comparar.
 */
export async function coletar({
  config,
  publicado,
  antigo = null,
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
  const noAr = await buscarAnterior(publicado, agente, buscar, liberado)
  const anterior = noAr ?? (antigo && (await buscarAnterior(antigo, agente, buscar, liberado)))
  const mesmaLiga = anterior?.liga === config.liga
  if (anterior) {
    const { situacao, motivo, proximaTentativa } = anterior.estado
    const parado = situacao === 'parado' && !aMao
    // O que se guardou da liga velha não segura a primeira coleta da nova; uma recusa segura.
    // Depois de uma falha comum, só uma pessoa tenta de novo antes da hora.
    const segura = situacao === 'falhou' ? !aMao : mesmaLiga || situacao !== 'certo'
    const cedo = agora() < Date.parse(proximaTentativa) && segura
    if (parado || cedo) {
      const velho = agora() - Date.parse(anterior.coletadoEm) > VELHO
      const alerta = parado ? motivo : velho ? 'a última coleta boa tem mais de 48 horas' : ''
      // Na primeira vez, o antigo já vai para o lugar novo.
      return comAviso(
        { arquivo: noAr ? null : anterior, alerta, urgente: parado },
        anterior,
        agora()
      )
    }
  }
  try {
    return comAviso({ ...(await colherAgora()), urgente: aMao }, anterior, agora())
  } catch (erro) {
    if (!anterior || !(erro instanceof NaoPublicar)) {
      throw erro
    }
    const estado = estadoDaFalha(erro, anterior.estado, agora())
    // Proibição só uma pessoa resolve, e quem rodou à mão está olhando.
    const urgente = aMao || estado.situacao === 'parado'
    return comAviso(
      { arquivo: { ...anterior, estado }, alerta: erro.message, urgente },
      anterior,
      agora()
    )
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
    const antes = liberado ? null : referenciaDe(anterior)
    const passo = config.limites.horasEntreComparacoes * HORA
    const vira = !antes || agora() - Date.parse(antes.coletadoEm) >= passo
    const { itens, semPreco, referencia } = antes
      ? comparar(lidos, antes, config.limites, vira)
      : { itens: lidos, semPreco: [], referencia: { itens: lidos, semPreco: [] } }
    const cambio = lerCambio(respostas, config, antes?.cambio)
    const extra = await colherEmpilhaveis(passo)
    alerta ||= extra.alerta
    guardarPor = Math.max(guardarPor, extra.espera)
    const hora = agora()
    const cambioDeAntes = vira ? cambio : (antes.cambio ?? cambio)
    const { nome, pagina, credito } = config.fonte
    const arquivo = {
      formato: FORMATO,
      liga: config.liga,
      coletadoEm: emTexto(hora),
      // Duas horas de folga para a agenda do GitHub, que atrasa e às vezes pula uma.
      valeAte: emTexto(hora + Math.max(guardarPor, config.horasEntreColetas * HORA) + 2 * HORA),
      fonte: { nome, pagina, credito },
      ...(cambio ? { cambio } : {}),
      itens: itens.toSorted((a, b) => (a.nome + a.base < b.nome + b.base ? -1 : 1)),
      semPreco,
      ...(extra.empilhaveis ? { empilhaveis: extra.empilhaveis } : {}),
      referencia: {
        coletadoEm: vira ? emTexto(hora) : antes.coletadoEm,
        ...referencia,
        ...(cambioDeAntes ? { cambio: cambioDeAntes } : {}),
        ...(extra.referencia ? { empilhaveis: extra.referencia } : {})
      },
      estado: {
        situacao: 'certo',
        motivo: '',
        desde: emTexto(hora),
        proximaTentativa: emTexto(hora + guardarPor)
      }
    }
    if (Buffer.byteLength(JSON.stringify(arquivo)) > MAIOR_ARQUIVO) {
      delete arquivo.empilhaveis
      delete arquivo.referencia.empilhaveis
      alerta ||= 'o arquivo ficou grande demais, e os empilháveis saíram dele'
    }
    return { arquivo, alerta }
  }

  /** Moedas, runas, gemas e o resto que se empilha, na mesma rodada. Nada daqui derruba os únicos: um
   *  tipo que falha fica sem preço, e uma recusa da fonte para os pedidos. */
  async function colherEmpilhaveis(passo) {
    const { empilhaveis: pedidos } = config.fonte
    const antes = mesmaLiga ? (anterior.empilhaveis ?? null) : null
    const guardada = mesmaLiga ? (referenciaDe(anterior).empilhaveis ?? null) : null
    const nada = { empilhaveis: antes, referencia: guardada, alerta: '', espera: 0 }
    if (!pedidos || (antes?.parado && !aMao)) {
      return nada
    }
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
            ...nada,
            empilhaveis: { ...(antes ?? vazio), parado: true },
            alerta: `empilháveis: ${erro.message}`
          }
        }
        if (erro.espera) {
          return { ...nada, espera: erro.espera }
        }
        console.warn(`Sem preço de ${tipo}: ${erro.message}`)
      }
    }
    const hora = agora()
    const idade = guardada ? hora - Date.parse(guardada.coletadoEm) : Infinity
    const comparavel = guardada?.moeda === moeda && idade <= VELHO ? guardada : null
    const vira = !comparavel || idade >= passo
    const { certos, guardados, fora } = semSaltos(precos, comparavel, {
      vezes: config.limites.vezesQueUmPrecoPodeMudar,
      espera: passo,
      hora,
      vira
    })
    if (!Object.keys(certos).length) {
      return nada
    }
    return {
      ...nada,
      empilhaveis: { coletadoEm: emTexto(hora), moeda, precos: certos },
      referencia: {
        coletadoEm: vira ? emTexto(hora) : comparavel.coletadoEm,
        moeda,
        precos: guardados,
        ...(Object.keys(fora).length ? { fora } : {})
      }
    }
  }
}

/** O arquivo do ramo já está no disco. O resto vai pela rede. */
const doDisco = (endereco, arquivo) => async (pedido, opcoes) => {
  if (pedido !== endereco) {
    return fetch(pedido, opcoes)
  }
  return existsSync(arquivo)
    ? new Response(readFileSync(arquivo))
    : new Response(null, { status: 404 })
}

async function rodar() {
  const pasta = import.meta.dirname
  const config = JSON.parse(readFileSync(join(pasta, 'config.json'), 'utf8'))
  if (!existsSync(join(pasta, dirname(NO_AR)))) {
    throw new NaoPublicar('falta ler o que está no ar: rode "node ramo.mjs ler" antes')
  }
  const publicado = pathToFileURL(join(pasta, NO_AR)).href
  const { arquivo, alerta, avisar } = await coletar({
    config,
    publicado,
    antigo: process.env.PRECOS_ANTIGO || null,
    aMao: process.env.PRECOS_A_MAO === 'true',
    liberado: process.env.PRECOS_LIBERAR === 'true',
    buscar: doDisco(publicado, join(pasta, NO_AR))
  })
  const diz = (linha) =>
    process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${linha}\n`)
  if (arquivo) {
    const destino = join(pasta, NOVO)
    mkdirSync(dirname(destino), { recursive: true })
    writeFileSync(destino, JSON.stringify(arquivo))
    diz('publicar=true')
  }
  if (avisar) {
    diz('avisar=true')
  }
  if (alerta) {
    console.error(`Atenção: ${alerta}`)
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
