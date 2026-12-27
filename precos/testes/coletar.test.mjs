import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { coletar, enderecoDoArquivo, pedirJson } from '../coletar.mjs'
import { AGORA, configCheia, internet, linhas, NO_AR, noAr, resposta } from './inventados.mjs'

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
  const { itens, ...resto } = (await feito).arquivo
  assert.deepEqual(resto, {
    formato: 1,
    liga: 'Liga Inventada',
    coletadoEm: '2030-01-01T12:00:00.000Z',
    valeAte: '2030-01-01T15:00:00.000Z',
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
      proximaTentativa: '2030-01-01T12:40:00.000Z'
    }
  })
  assert.equal(itens.length, 60)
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

test('o arquivo no ar pode ser uma página ou um gist', () => {
  assert.equal(enderecoDoArquivo('https://a.invalid/x'), 'https://a.invalid/x/v1/unicos.json')
  assert.equal(
    enderecoDoArquivo('https://a.invalid/raw/unicos.json'),
    'https://a.invalid/raw/unicos.json'
  )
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

test('falha que continua: `desde` não anda, e a mesma falha não publica de novo', async () => {
  const desde = daqui(-7)
  const falhando = estadoNoAr({ situacao: 'falhou', motivo: 'outro', desde })
  const paginas = { [NO_AR]: falhando, [FONTE]: new Error('sem rede') }
  const { arquivo } = await rodar(paginas).feito
  assert.equal(arquivo.estado.desde, desde)
  const { arquivo: denovo, alerta } = await rodar({ ...paginas, [NO_AR]: arquivo }).feito
  assert.equal(denovo, null)
  assert.ok(alerta)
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
  assert.deepEqual(await feito, { arquivo: null, alerta: '' })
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

test('preço de empilhável que salta sai por uma rodada', async () => {
  const antes = { coletadoEm: daqui(-1), moeda: 'exalted', precos: { 'Orbe a': 1, 'Orbe b': 1 } }
  const novo = { [doTipo('Moedas')]: pilha({ a: 9, b: 2 }) }
  const { arquivo } = await comPilhas(novo, noAr(60, { empilhaveis: antes })).feito
  assert.deepEqual(arquivo.empilhaveis.precos, { 'Orbe b': 2 })
  const seguinte = await comPilhas(novo, arquivo, { agora: () => AGORA + 3_600_000 }).feito
  assert.deepEqual(seguinte.arquivo.empilhaveis.precos, { 'Orbe a': 9, 'Orbe b': 2 })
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

test('o programa, sem o endereço do arquivo no ar, recusa, não pede e não escreve nada', () => {
  const raiz = join(import.meta.dirname, '..')
  const { PRECOS_NO_AR: _, ...env } = process.env
  const { status, stderr } = spawnSync(process.execPath, [join(raiz, 'coletar.mjs')], {
    encoding: 'utf8',
    env
  })
  assert.equal(status, 1)
  assert.match(stderr, /PRECOS_NO_AR/)
  assert.ok(!existsSync(join(raiz, 'saida')))
})
