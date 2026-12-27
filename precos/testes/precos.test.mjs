import assert from 'node:assert/strict'
import test from 'node:test'
import { comparar, faltasDaConfiguracao, lerItens } from '../precos.mjs'
import { configCheia, linha, linhas, noAr, resposta } from './inventados.mjs'

const config = configCheia()
const ler = (lista, liga) => lerItens([resposta(lista, liga)], config)

test('configuração vazia diz tudo o que falta, e a cheia não falta nada', () => {
  const faltas = faltasDaConfiguracao({}).join('\n')
  for (const falta of ['contato', 'regrasConferidasEm', 'liga', 'pedidos', 'campos.valor']) {
    assert.match(faltas, new RegExp(falta))
  }
  assert.deepEqual(faltasDaConfiguracao(config), [])
})

test('sem um contato de verdade, não roda', () => {
  for (const contato of ['', 'sem arroba', 'a@example.com', 'a@exemplo.org', 'teste@projeto.org']) {
    assert.match(faltasDaConfiguracao(configCheia({ contato })).join(), /contato/, contato)
  }
})

test('lê nome, base, valor e moeda', () => {
  assert.deepEqual(ler(linhas(60))[3], {
    nome: 'Único 3',
    base: 'Base Inventada',
    valor: 13,
    moeda: 'exalted'
  })
})

test('fonte vazia, de outro formato ou de outra liga é recusada inteira', () => {
  assert.throws(() => ler([]), /vazia/)
  assert.throws(() => lerItens([{ outra: [] }], configCheiaSemLiga()), /formato/)
  assert.throws(() => ler(linhas(60), 'Outra Liga'), /outra liga/)
  assert.throws(
    () => ler(linhas(60).map((l) => ({ ...l, preco: { v: '10', m: 'ex' } }))),
    /formato/
  )
  assert.throws(() => ler(linhas(10)), /menos que o mínimo/)
  assert.throws(() => ler(linhas(2001)), /mais do que existe/)
})

function configCheiaSemLiga() {
  const outra = configCheia()
  outra.fonte.campos.liga = ''
  return outra
}

test('item sem confiança fica de fora, e os outros seguem', () => {
  const ruins = [
    linha(100, { preco: { v: 0, m: 'ex' } }),
    linha(101, { preco: { v: 1e9, m: 'ex' } }),
    linha(102, { q: 1 }),
    linha(103, { preco: { v: 5, m: 'moeda-nova' } }),
    linha(104, { n: '<b>x</b>' }),
    linha(5, { preco: { v: 900, m: 'ex' } })
  ]
  const nomes = ler([...linhas(60), ...ruins]).map((item) => item.nome)
  assert.equal(nomes.length, 59)
  assert.ok(!nomes.includes('Único 5'), 'duas versões do mesmo item: nenhuma vale')
})

const comSalto = (valor, quais = [7]) =>
  ler(linhas(60).map((l, numero) => (quais.includes(numero) ? linha(numero, { preco: valor }) : l)))

test('preço que salta sai até se repetir, e o número suspeito não aparece', () => {
  let atual = noAr(60)
  for (let leitura = 1; leitura <= 5; leitura += 1) {
    atual = { ...atual, ...comparar(comSalto({ v: 777, m: 'ex' }), atual, config.limites) }
    assert.equal(atual.itens.length, 59)
    assert.deepEqual(atual.semPreco, [
      {
        nome: 'Único 7',
        base: 'Base Inventada',
        ultimoConfiavel: { valor: 17, moeda: 'exalted' },
        leituras: leitura,
        salto: { moeda: 'exalted', dobras: 6 }
      }
    ])
    assert.ok(!JSON.stringify(atual).includes('777'))
  }
  atual = { ...atual, ...comparar(comSalto({ v: 777, m: 'ex' }), atual, config.limites) }
  assert.equal(atual.itens.find((item) => item.nome === 'Único 7').valor, 777)
  assert.deepEqual(atual.semPreco, [])
})

test('números que saltam cada vez para um lado nunca são aceitos', () => {
  let atual = noAr(60)
  for (const valor of [777, 9000, 300, 123500, 2000, 40000, 500, 90000]) {
    atual = { ...atual, ...comparar(comSalto({ v: valor, m: 'ex' }), atual, config.limites) }
    assert.equal(atual.itens.length, 59)
  }
})

test('preço que volta ao normal volta ao arquivo na hora', () => {
  const salto = {
    ...noAr(60),
    ...comparar(comSalto({ v: 777, m: 'ex' }), noAr(60), config.limites)
  }
  assert.equal(comparar(ler(linhas(60)), salto, config.limites).itens.length, 60)
})

test('trocar de moeda também é salto', () => {
  const { semPreco } = comparar(comSalto({ v: 17, m: 'dv' }), noAr(60), config.limites)
  assert.equal(semPreco.length, 1)
})

test('item que some e volta com outro número não passa por item novo', () => {
  const semOSete = ler(linhas(60).filter((_, numero) => numero !== 7))
  const depois = { ...noAr(60), ...comparar(semOSete, noAr(60), config.limites) }
  assert.equal(depois.semPreco[0].leituras, 0)
  const volta = comparar(comSalto({ v: 777, m: 'ex' }), depois, config.limites)
  assert.equal(volta.itens.length, 59)
  assert.equal(volta.semPreco[0].leituras, 1)
})

test('muitos saltos ou muitos sumiços de uma vez recusam tudo', () => {
  const todos = linhas(60).map((_, numero) => numero)
  assert.throws(
    () => comparar(comSalto({ v: 9000, m: 'ex' }, todos), noAr(60), config.limites),
    /saltaram/
  )
  assert.throws(() => comparar(ler(linhas(60)), noAr(200), config.limites), /sumiram/)
})

test('preço zero nunca sai, nem com o menor valor em zero', () => {
  const semMinimo = { ...config, limites: { ...config.limites, menorValor: 0 } }
  const itens = lerItens(
    [resposta([...linhas(60), linha(99, { preco: { v: 0, m: 'ex' } })])],
    semMinimo
  )
  assert.equal(itens.length, 60)
})
