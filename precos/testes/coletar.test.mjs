import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { coletar, pedirJson } from '../coletar.mjs'
import {
  AGORA,
  configCheia,
  internet,
  linha,
  linhas,
  NO_AR,
  noAr,
  resposta
} from './inventados.mjs'

const FONTE = 'https://fonte.invalid/a'
const rodar = (paginas, muda = {}) => {
  const { buscar, pedidos } = internet(paginas)
  const feito = coletar({
    config: configCheia(),
    publicado: NO_AR,
    buscar,
    agora: () => AGORA,
    pausa: 0,
    ...muda
  })
  return { feito, pedidos }
}

test('escreve o arquivo do contrato', async () => {
  const { feito, pedidos } = rodar({ [NO_AR]: noAr(60), [FONTE]: resposta(linhas(60)) })
  const { itens, referencia, ...resto } = (await feito).arquivo
  assert.deepEqual(resto, {
    formato: 1,
    liga: 'Liga Inventada',
    coletadoEm: '2030-01-01T12:00:00.000Z',
    valeAte: '2030-01-01T14:30:00.000Z',
    fonte: {
      nome: 'Fonte Inventada',
      pagina: 'https://fonte.invalid',
      credito: 'Preços inventados'
    },
    semPreco: [],
    estado: {
      situacao: 'certo',
      motivo: '',
      desde: '2030-01-01T12:00:00.000Z',
      proximaTentativa: '2030-01-01T12:20:00.000Z'
    }
  })
  assert.equal(itens.length, 60)
  assert.equal(referencia.coletadoEm, noAr(0).coletadoEm)
  assert.deepEqual(Object.keys(itens[0]), ['nome', 'base', 'valor', 'moeda'])
  assert.deepEqual(
    pedidos.map((pedido) => pedido.endereco),
    [NO_AR, FONTE]
  )
  const { headers, redirect } = pedidos[1].opcoes
  assert.match(headers['User-Agent'], /^PathOfNewbie-precos\/1 .*contato@projeto-inventado\.org/)
  assert.equal(redirect, 'error')
})

test('vale até a próxima coleta da agenda, com duas horas de folga', async () => {
  const { feito } = rodar(
    { [NO_AR]: noAr(60), [FONTE]: resposta(linhas(60)) },
    { config: configCheia({ horasEntreColetas: 3 }) }
  )
  assert.equal((await feito).arquivo.valeAte, '2030-01-01T17:00:00.000Z')
})

test('sem contato, nenhum pedido sai', async () => {
  const { feito, pedidos } = rodar({}, { config: configCheia({ contato: '' }) })
  await assert.rejects(feito, /contato/)
  assert.equal(pedidos.length, 0)
})

const estadoNoAr = (estado) => noAr(60, { estado: { ...noAr(0).estado, ...estado } })
const daqui = (horas) => new Date(AGORA + horas * 3_600_000).toISOString()

test('fonte fora do ar, com erro ou estragada: os preços e a hora ficam, só o estado muda', async () => {
  const falhas = [
    new Error('sem rede'),
    new Response('quebrou', { status: 500 }),
    new Response('<html>'),
    resposta([])
  ]
  for (const falha of falhas) {
    const { feito, pedidos } = rodar({ [NO_AR]: noAr(60), [FONTE]: falha })
    const { arquivo, alerta } = await feito
    assert.ok(alerta)
    assert.deepEqual({ ...arquivo, estado: null }, { ...noAr(60), estado: null })
    assert.equal(arquivo.estado.situacao, 'falhou')
    assert.equal(arquivo.estado.motivo, alerta)
    assert.equal(pedidos.filter((pedido) => pedido.endereco === FONTE).length, 1)
  }
})

/** Um dia de agenda: a cada hora, o que foi publicado é o que a hora seguinte lê. */
async function horas(quantas, recusa, muda = {}) {
  let atual = noAr(60)
  let naFonte = 0
  const alertas = []
  for (let hora = 0; hora < quantas; hora += 1) {
    const { feito, pedidos } = rodar(
      { [NO_AR]: atual, [FONTE]: recusa(hora) },
      { agora: () => AGORA + hora * 3_600_000, ...muda }
    )
    const { arquivo, alerta } = await feito
    atual = arquivo ?? atual
    alertas.push(alerta)
    naFonte += pedidos.filter((pedido) => pedido.endereco === FONTE).length
  }
  return { atual, naFonte, alertas }
}

test('"pedidos demais": espera o tempo pedido, em segundos ou em data', async () => {
  const naData = new Date(AGORA + 24 * 3_600_000).toUTCString()
  for (const cabecalho of [{ 'retry-after': '86400' }, { 'retry-after': naData }, {}]) {
    const recusa = () => new Response('', { status: 429, headers: cabecalho })
    const { atual, naFonte, alertas } = await horas(24, recusa)
    assert.equal(naFonte, 1)
    assert.equal(atual.estado.situacao, 'esperando')
    assert.equal(atual.estado.proximaTentativa, daqui(24))
    assert.equal(alertas.filter(Boolean).length, 1, 'avisa uma vez')
    assert.equal((await horas(25, recusa)).naFonte, 2, 'e volta quando a espera acaba')
  }
})

test('a espera é a que a fonte disse, em data ou com 503', async () => {
  const emDezHoras = new Date(AGORA + 10 * 3_600_000).toUTCString()
  for (const [status, pedida] of [
    [429, emDezHoras],
    [503, '36000']
  ]) {
    const falha = new Response('', { status, headers: { 'retry-after': pedida } })
    const { arquivo } = await rodar({ [NO_AR]: noAr(60), [FONTE]: falha }).feito
    assert.equal(arquivo.estado.situacao, 'esperando')
    assert.equal(arquivo.estado.proximaTentativa, daqui(10))
  }
})

test('falha que continua: `desde` não anda', async () => {
  const desde = daqui(-7)
  const falhando = estadoNoAr({ situacao: 'falhou', motivo: 'outro', desde })
  const { arquivo } = await rodar({ [NO_AR]: falhando, [FONTE]: new Error('sem rede') }).feito
  assert.equal(arquivo.estado.desde, desde)
})

/** Rodadas de meia em meia hora: o que uma publica é o que a seguinte lê. */
async function rodadas(quantas, naFonte, comeco = noAr(60), muda = {}) {
  let atual = comeco
  const passos = []
  for (let vez = 0; vez < quantas; vez += 1) {
    const { feito } = rodar(
      { [NO_AR]: atual, [FONTE]: naFonte(vez / 2, atual) },
      { agora: () => AGORA + vez * 1_800_000, ...muda }
    )
    const feita = await feito
    atual = feita.arquivo ?? atual
    passos.push({ ...feita, hora: vez / 2, noAr: atual })
  }
  return passos
}
const semRede = () => new Error('sem rede')

test('só a terceira falha seguida manda e-mail, e depois uma vez a cada 12 horas', async () => {
  const avisos = (passos) => passos.filter(({ avisar }) => avisar).map(({ hora }) => hora)
  assert.deepEqual(avisos(await rodadas(60, semRede)), [1, 13, 25])
  const umaSimUmaNao = (hora) => (Number.isInteger(hora) ? semRede() : resposta(linhas(60)))
  assert.deepEqual(avisos(await rodadas(20, umaSimUmaNao)), [])
  const daMao = await rodar({ [NO_AR]: noAr(60), [FONTE]: semRede() }, { aMao: true }).feito
  assert.equal(daMao.avisar, true, 'quem rodou à mão vê na hora')
  const proibido = () => new Response('', { status: 403 })
  assert.deepEqual(avisos(await rodadas(30, proibido)), [0, 12], 'proibição só uma pessoa resolve')
})

test('sem nada mudado nos preços, grava a hora nova', async () => {
  const [, segunda] = await rodadas(2, () => resposta(linhas(60)))
  assert.equal(segunda.arquivo.coletadoEm, daqui(0.5))
  assert.equal(segunda.arquivo.estado.situacao, 'certo')
})

const comOSete = (valor) =>
  resposta(linhas(60).map((l, i) => (i === 7 ? linha(7, { preco: { v: valor, m: 'ex' } }) : l)))
const precoDoSete = ({ noAr: { itens } }) => itens.find(({ nome }) => nome === 'Único 7')?.valor

test('um salto só entra depois de 60 horas, como quando a coleta era de 12 em 12', async () => {
  const passos = await rodadas(160, () => comOSete(777))
  const entrou = passos.find((passo) => precoDoSete(passo) === 777)
  // O arquivo do começo é de uma hora antes: a primeira leitura que conta é a das 11 horas.
  assert.equal(entrou.hora, 71)
  assert.ok(passos.slice(0, 142).every((passo) => precoDoSete(passo) === undefined))
})

test('preço falso por poucas horas não entra, nem subindo aos poucos', async () => {
  // Quatro vezes a cada meia hora: cada degrau passaria se o de antes fosse a medida.
  const degraus = await rodadas(12, (hora) => comOSete(Math.min(17 * 4 ** (hora * 2), 90_000)))
  assert.ok(degraus.every((passo) => (precoDoSete(passo) ?? 0) <= 17 * 5))
  // Só nas horas em que a referência é trocada: as leituras normais entre elas desfazem a conta.
  const naHora = await rodadas(200, (hora, { referencia }) => {
    const vira =
      AGORA + hora * 3_600_000 - Date.parse(referencia?.coletadoEm ?? AGORA) >= 43_200_000
    return comOSete(vira ? 777 : 17)
  })
  assert.ok(naHora.every((passo) => precoDoSete(passo) !== 777))
})

test('item novo que salta na meia hora seguinte também é segurado', async () => {
  const comNovo = (valor) => resposta([...linhas(60), linha(99, { preco: { v: valor, m: 'ex' } })])
  const passos = await rodadas(4, (hora) => comNovo(hora < 1 ? 10 : 5000))
  const valores = passos.map(
    ({ noAr: { itens } }) => itens.find((i) => i.nome === 'Único 99')?.valor
  )
  assert.deepEqual(valores, [10, 10, undefined, undefined])
})

test('sumiços e saltos de muitos aos poucos também recusam tudo', async () => {
  const sumindo = await rodadas(8, (hora) => resposta(linhas(100 - hora * 2 * 10)), noAr(100))
  assert.match(sumindo[5].alerta, /sumiram/)
  assert.ok(sumindo.every(({ noAr: { itens } }) => itens.length >= 60))
  const saltando = await rodadas(4, (hora) =>
    resposta(
      linhas(60).map((l, i) => (i < hora * 2 * 6 ? { ...l, preco: { v: 9000, m: 'ex' } } : l))
    )
  )
  assert.match(saltando[3].alerta, /saltaram/)
})

test('a primeira vez no ramo compara com o arquivo antigo, sem pessoa', async () => {
  const ANTIGO = 'https://antigo.invalid/unicos.json'
  const salto = { [ANTIGO]: noAr(60), [FONTE]: comOSete(777) }
  const { arquivo } = await rodar(salto, { antigo: ANTIGO }).feito
  assert.equal(arquivo.itens.length, 59)
  assert.equal(arquivo.coletadoEm, daqui(0))
  // Com um no ramo, o antigo nem é lido.
  const { feito, pedidos } = rodar({ ...salto, [NO_AR]: noAr(60) }, { antigo: ANTIGO })
  await feito
  assert.ok(!pedidos.some(({ endereco }) => endereco === ANTIGO))
  // Cedo demais para a fonte: o antigo já vai para o lugar novo.
  const cedo = estadoNoAr({ proximaTentativa: daqui(0.1) })
  const copia = await rodar({ [ANTIGO]: cedo }, { antigo: ANTIGO }).feito
  assert.deepEqual(copia.arquivo, cedo)
})

test('uma recusa sem prazo certo espera pelo menos 40 minutos', async () => {
  const falha = new Response('', { status: 429, headers: { 'retry-after': '5' } })
  const { arquivo } = await rodar({ [NO_AR]: noAr(60), [FONTE]: falha }).feito
  assert.equal(arquivo.estado.proximaTentativa, new Date(AGORA + 40 * 60_000).toISOString())
})

test('falha comum: outra rodada logo depois não pede de novo, e uma pessoa pede', async () => {
  const caiu = () => ({ [NO_AR]: noAr(60), [FONTE]: new Error('sem rede') })
  const { arquivo } = await rodar(caiu()).feito
  const depois = (minutos, muda) =>
    rodar(
      { [NO_AR]: arquivo, [FONTE]: resposta(linhas(60)) },
      { agora: () => AGORA + minutos * 60_000, ...muda }
    )
  const cedo = depois(1)
  assert.equal((await cedo.feito).arquivo, null)
  assert.equal(cedo.pedidos.length, 1)
  assert.equal((await depois(1, { aMao: true }).feito).arquivo.estado.situacao, 'certo')
  assert.equal((await depois(30).feito).arquivo.estado.situacao, 'certo')
})

test('a espera vale também para quem roda à mão', async () => {
  const esperando = estadoNoAr({ situacao: 'esperando', proximaTentativa: daqui(5) })
  const muda = { aMao: true, liberado: true }
  const { feito, pedidos } = rodar({ [NO_AR]: esperando, [FONTE]: resposta(linhas(60)) }, muda)
  assert.equal((await feito).arquivo, null)
  assert.equal(pedidos.length, 1)
})

test('proibido, ou espera de mais de uma semana: para e avisa até uma pessoa rodar à mão', async () => {
  const semanas = { 'retry-after': '99999999' }
  for (const [status, headers] of [
    [403, {}],
    [429, semanas]
  ]) {
    const { atual, naFonte, alertas } = await horas(
      200,
      () => new Response('', { status, headers })
    )
    assert.equal(naFonte, 1)
    assert.equal(atual.estado.situacao, 'parado')
    assert.ok(alertas.every(Boolean))
    const { feito } = rodar({ [NO_AR]: atual, [FONTE]: resposta(linhas(60)) }, { aMao: true })
    assert.equal((await feito).arquivo.estado.situacao, 'certo')
  }
})

test('cedo demais, nem pergunta à fonte', async () => {
  const cedo = estadoNoAr({ proximaTentativa: daqui(0.1) })
  const { feito, pedidos } = rodar({ [NO_AR]: cedo, [FONTE]: resposta(linhas(60)) })
  assert.deepEqual(await feito, { arquivo: null, alerta: '', avisar: false })
  assert.equal(pedidos.length, 1)
})

test('respeita o tempo que a fonte pede para guardar, até um dia', async () => {
  for (const [segundos, volta, vale] of [
    [7200, 2, 4],
    [31536000, 24, 26]
  ]) {
    const demorada = Response.json(resposta(linhas(60)), {
      headers: { 'cache-control': `public, max-age=${segundos}` }
    })
    const { arquivo } = await rodar({ [NO_AR]: noAr(60), [FONTE]: demorada }).feito
    assert.equal(arquivo.estado.proximaTentativa, daqui(volta))
    assert.equal(arquivo.valeAte, daqui(vale))
  }
})

test('arquivo no ar com mais de 48 horas sempre dá alerta', async () => {
  const velho = estadoNoAr({ situacao: 'esperando', proximaTentativa: daqui(5) })
  velho.coletadoEm = daqui(-49)
  assert.match((await rodar({ [NO_AR]: velho }).feito).alerta, /48 horas/)
})

test('vários pedidos vão um de cada vez, e a falha de um cancela tudo', async () => {
  const config = configCheia()
  config.fonte.pedidos = ['a', 'b', 'c'].map((parte) => `https://fonte.invalid/${parte}`)
  const { buscar, pedidos } = internet({ [NO_AR]: noAr(60), [FONTE]: resposta(linhas(60)) })
  let juntos = 0
  const umPorVez = async (...pedido) => {
    juntos += 1
    assert.equal(juntos, 1)
    await new Promise((pronto) => setTimeout(pronto, 5))
    juntos -= 1
    return buscar(...pedido)
  }
  const { alerta } = await rodar({}, { config, buscar: umPorVez }).feito
  assert.match(alerta, /404/)
  assert.equal(pedidos.length, 3, 'o terceiro da fonte nem saiu')
})

test('sem arquivo no ar, ou com ele estragado, só uma pessoa libera', async () => {
  for (const paginas of [{}, { [NO_AR]: { formato: 1 } }]) {
    const tudo = { ...paginas, [FONTE]: resposta(linhas(60)) }
    await assert.rejects(rodar(tudo).feito)
    assert.equal((await rodar(tudo, { liberado: true }).feito).arquivo.itens.length, 60)
  }
  // Fora do ar por um momento não é estragado: ali pode estar escrita uma espera.
  const semResposta = { [NO_AR]: new Error('sem rede'), [FONTE]: resposta(linhas(60)) }
  await assert.rejects(rodar(semResposta, { liberado: true }).feito)
})

test('liga nova só começa com uma pessoa, e não compara com a velha', async () => {
  const velha = { ...estadoNoAr({ proximaTentativa: daqui(20) }), liga: 'Liga Velha' }
  const tudo = { [NO_AR]: velha, [FONTE]: resposta(linhas(500)) }
  const { feito, pedidos } = rodar(tudo)
  const { arquivo, alerta } = await feito
  assert.match(alerta, /liberar/)
  assert.equal(arquivo.liga, 'Liga Velha')
  assert.equal(pedidos.length, 1)
  assert.equal((await rodar(tudo, { aMao: true, liberado: true }).feito).arquivo.itens.length, 500)
  velha.estado.situacao = 'esperando'
  const esperando = rodar(tudo, { aMao: true, liberado: true })
  assert.equal((await esperando.feito).arquivo, null, 'trocar de liga não fura a espera')
})

const TIPOS = ['Moedas', 'Runas']
const doTipo = (tipo) => `https://fonte.invalid/troca?tipo=${tipo}`
const comEmpilhaveis = () => {
  const config = configCheia()
  config.fonte.empilhaveis = {
    pedido: 'https://fonte.invalid/troca?tipo={tipo}',
    tipos: TIPOS,
    campos: {
      lista: 'linhas',
      codigo: 'c',
      valor: 'v',
      nomes: 'nomes',
      codigoDoNome: 'c',
      nome: 'n',
      moedaDaResposta: 'm'
    }
  }
  return config
}
const pilha = (precos) => ({
  m: 'ex',
  linhas: Object.entries(precos).map(([c, v]) => ({ c, v })),
  nomes: Object.keys(precos).map((c) => ({ c, n: `Orbe ${c}` }))
})
const comPilhas = (paginas, noArAgora = noAr(60), muda = {}) =>
  rodar(
    { [NO_AR]: noArAgora, [FONTE]: resposta(linhas(60)), ...paginas },
    { config: comEmpilhaveis(), ...muda }
  )

test('os empilháveis entram na mesma rodada, ao lado do que a versão 0.4.1 lê', async () => {
  const { feito, pedidos } = comPilhas({
    [doTipo('Moedas')]: pilha({ a: 2, b: 0.00012346 }),
    [doTipo('Runas')]: pilha({ c: 7 })
  })
  const { arquivo, alerta } = await feito
  assert.equal(alerta, '')
  assert.deepEqual(arquivo.empilhaveis, {
    coletadoEm: '2030-01-01T12:00:00.000Z',
    moeda: 'exalted',
    precos: { 'Orbe a': 2, 'Orbe b': 0.0001235, 'Orbe c': 7 }
  })
  const { arquivo: sem } = await rodar({ [NO_AR]: noAr(60), [FONTE]: resposta(linhas(60)) }).feito
  const { empilhaveis: _novo, ...velho } = arquivo
  delete velho.referencia.empilhaveis
  assert.deepEqual(velho, sem)
  assert.equal(pedidos.length, 4)
})

test('um tipo que falha não derruba os outros nem os únicos', async () => {
  for (const falha of [new Response('', { status: 404 }), new Response('<html>'), { m: 'ex' }]) {
    const { arquivo, alerta } = await comPilhas({
      [doTipo('Moedas')]: falha,
      [doTipo('Runas')]: pilha({ c: 7 })
    }).feito
    assert.equal(alerta, '')
    assert.equal(arquivo.itens.length, 60)
    assert.deepEqual(arquivo.empilhaveis.precos, { 'Orbe c': 7 })
  }
})

test('a fonte recusa os empilháveis: para neles, avisa, e os únicos seguem', async () => {
  const { feito, pedidos } = comPilhas({ [doTipo('Moedas')]: new Response('', { status: 403 }) })
  const { arquivo, alerta } = await feito
  assert.match(alerta, /403/)
  assert.equal(arquivo.itens.length, 60)
  assert.equal(arquivo.empilhaveis.parado, true)
  assert.equal(pedidos.length, 3)
  const depois = { agora: () => AGORA + 3_600_000 }
  const outra = comPilhas({}, arquivo, depois)
  assert.equal((await outra.feito).arquivo.empilhaveis.parado, true)
  assert.equal(outra.pedidos.length, 2)
  const volta = comPilhas({ [doTipo('Moedas')]: pilha({ a: 1 }) }, arquivo, {
    ...depois,
    aMao: true
  })
  assert.equal((await volta.feito).arquivo.empilhaveis.parado, undefined)
})

test('"pedidos demais" nos empilháveis vale para a rodada seguinte inteira', async () => {
  const cheio = new Response('', { status: 429, headers: { 'retry-after': '36000' } })
  const { arquivo } = await comPilhas({ [doTipo('Moedas')]: cheio }).feito
  assert.equal(arquivo.estado.proximaTentativa, daqui(10))
})

test('preço de empilhável que salta sai por 12 horas, e não por uma rodada', async () => {
  const antes = { coletadoEm: daqui(-1), moeda: 'exalted', precos: { 'Orbe a': 1, 'Orbe b': 1 } }
  const novo = { [doTipo('Moedas')]: pilha({ a: 9, b: 2 }) }
  let atual = noAr(60, { empilhaveis: antes })
  for (let vez = 0; vez <= 24; vez += 1) {
    const agora = () => AGORA + vez * 1_800_000
    atual = (await comPilhas(novo, atual, { agora }).feito).arquivo
    const esperado = vez < 24 ? { 'Orbe b': 2 } : { 'Orbe a': 9, 'Orbe b': 2 }
    assert.deepEqual(atual.empilhaveis.precos, esperado, `rodada ${vez}`)
  }
})

test('perto do limite do app 0.4.1, os empilháveis saem do arquivo', async () => {
  const muitos = Object.fromEntries(
    Array.from({ length: 9_000 }, (_, i) => [`${i}${'x'.repeat(60)}`, 1])
  )
  const { arquivo, alerta } = await comPilhas({ [doTipo('Moedas')]: pilha(muitos) }).feito
  assert.equal(arquivo.empilhaveis, undefined)
  assert.match(alerta, /grande demais/)
})

test('resposta grande demais é recusada', async () => {
  const { buscar } = internet({ [FONTE]: new Response('9'.repeat(5_000_001)) })
  await assert.rejects(pedirJson(FONTE, 'teste', buscar), /não se lê/)
})

test('o programa, sem ter lido o ramo, recusa, não pede e não escreve nada', () => {
  const raiz = join(import.meta.dirname, '..')
  const { status, stderr } = spawnSync(process.execPath, [join(raiz, 'coletar.mjs')], {
    encoding: 'utf8'
  })
  assert.equal(status, 1)
  assert.match(stderr, /ramo\.mjs ler/)
  assert.ok(!existsSync(join(raiz, 'saida')))
})

test('no config.json de verdade, cada proteção cobre o tempo de quando eram duas coletas por dia', () => {
  const { horasEntreColetas, limites } = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'config.json'), 'utf8')
  )
  assert.equal(horasEntreColetas, 0.5)
  assert.equal(limites.horasEntreComparacoes, 12)
  assert.equal((limites.leiturasParaAceitarMudanca - 1) * limites.horasEntreComparacoes, 60)
})
