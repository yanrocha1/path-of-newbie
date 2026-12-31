import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { coletar } from '../coletar.mjs'
import { conferirLiga, faltasDaConfiguracao, lerCambio, lerItens } from '../precos.mjs'
import { AGORA, configCheia, internet, NO_AR } from './inventados.mjs'

// O caminho de cada campo é o do config.json de verdade; itens, liga e limites são inventados.
const ler = (...partes) => JSON.parse(readFileSync(join(import.meta.dirname, ...partes), 'utf8'))
const deVerdade = ler('..', 'config.json')
const { ligas, respostas } = ler('exemplo-da-fonte.json')
const limites = { ...configCheia().limites, minimoDeItens: 1, minimoDeAmostras: 3 }
const config = { ...deVerdade, liga: 'Liga Inventada', limites }

const semCore = (muda) => respostas.map((r) => ({ ...r, core: { ...r.core, ...muda } }))
const paginas = () => ({
  [deVerdade.fonte.ligas.pedido]: ligas,
  ...Object.fromEntries(
    deVerdade.fonte.pedidos.map((modelo, numero) => [
      modelo.replace('{liga}', 'Liga%20Inventada'),
      {
        ...respostas[numero % 3],
        lines: respostas[numero % 3].lines.map((l) => ({ ...l, name: `${l.name} ${numero}` }))
      }
    ])
  )
})
const rodar = (rede, muda = {}) =>
  coletar({ config, publicado: NO_AR, buscar: rede.buscar, agora: () => AGORA, pausa: 0, ...muda })

test('o config.json de verdade está completo, sem e-mail e sem nome', () => {
  assert.deepEqual(faltasDaConfiguracao(deVerdade), [])
  assert.ok(!deVerdade.contato.includes('@'))
})

test('lê o formato da fonte: a moeda vem da resposta, e a base separa itens de mesmo nome', () => {
  assert.deepEqual(lerItens(respostas, config), [
    { nome: 'Único Caro', base: 'Machado Inventado', valor: 3.5, moeda: 'divine' },
    { nome: 'Único Caro', base: 'Machado Inventado Melhor', valor: 9, moeda: 'divine' },
    { nome: 'Único Barato', base: 'Machado Inventado', valor: 0.004, moeda: 'divine' },
    { nome: 'Único Raro', base: 'Elmo Inventado', valor: 7, moeda: 'divine', incerto: true },
    { nome: 'Único Comum', base: 'Anel Inventado', valor: 0.1, moeda: 'divine' }
  ])
})

test('moeda principal desconhecida ou ausente recusa tudo', () => {
  for (const primary of [undefined, 'mirror', '']) {
    assert.throws(() => lerItens(semCore({ primary }), config), /em que moeda/)
  }
})

test('câmbio: quanto vale uma de cada, em exalted, pelo valor do meio', () => {
  assert.deepEqual(lerCambio(respostas, config), { chaos: 10.5, exalted: 1, divine: 202 })
  const emExalted = semCore({ primary: 'exalted', rates: { divine: 0.005, chaos: 0.1 } })
  assert.deepEqual(lerCambio(emExalted, config), { chaos: 10, exalted: 1, divine: 200 })
})

test('câmbio faltando, que não combina ou que saltou recusa tudo', () => {
  for (const rates of [
    undefined,
    {},
    { exalted: 200 },
    { exalted: 0, chaos: 20 },
    { exalted: 'x', chaos: 1 }
  ]) {
    assert.throws(() => lerCambio(semCore({ rates }), config), /não trouxe o câmbio/)
  }
  const torto = [...respostas, { core: { primary: 'divine', rates: { exalted: 900, chaos: 20 } } }]
  assert.throws(() => lerCambio(torto, config), /não combinam/)
  const antes = { chaos: 10, exalted: 1, divine: 60 }
  assert.throws(() => lerCambio(respostas, config, antes), /saltou/)
  assert.ok(lerCambio(respostas, config, { ...antes, divine: 150 }))
})

test('pede a lista de ligas e depois um tipo de cada vez, com a liga no endereço', async () => {
  const rede = internet(paginas())
  const { arquivo, alerta } = await rodar(rede, { liberado: true })
  assert.equal(alerta, '')
  assert.deepEqual(arquivo.cambio, { chaos: 10.5, exalted: 1, divine: 202 })
  const daFonte = rede.pedidos.filter(({ endereco }) => endereco !== NO_AR)
  assert.equal(daFonte.length, 7 + 13)
  assert.equal(daFonte[0].endereco, deVerdade.fonte.ligas.pedido)
  assert.ok(
    daFonte
      .slice(1, 7)
      .every(({ endereco }) => endereco.includes('league=Liga%20Inventada&type=Unique'))
  )
  assert.equal(
    daFonte[0].opcoes.headers['User-Agent'],
    'PathOfNewbie-precos/1 (contato: https://github.com/yanrocha1)'
  )
})

test('liga que saiu da lista para antes de pedir preços; liga nova avisa e continua', async () => {
  const semLiga = internet({ ...paginas(), [deVerdade.fonte.ligas.pedido]: [{ id: 'Outra' }] })
  await assert.rejects(rodar(semLiga, { liberado: true }), /não está mais na lista/)
  assert.equal(semLiga.pedidos.length, 2)
  const nova = internet({
    ...paginas(),
    [deVerdade.fonte.ligas.pedido]: [{ id: 'Nova' }, ...ligas]
  })
  const { arquivo, alerta } = await rodar(nova, { liberado: true })
  assert.match(alerta, /liga mais nova/)
  assert.ok(arquivo.itens.length)
  assert.throws(() => conferirLiga({ quebrou: true }, config), /não está mais na lista/)
})

test('o câmbio é comparado com o da referência, e não com o da última leitura', async () => {
  const { arquivo } = await rodar(internet(paginas()), { liberado: true })
  const referencia = { ...arquivo.referencia, cambio: { chaos: 10.5, exalted: 1, divine: 20 } }
  const depois = { ...arquivo, referencia }
  const seguinte = await rodar(internet({ ...paginas(), [NO_AR]: depois }), {
    agora: () => AGORA + 3_600_000
  })
  assert.match(seguinte.alerta, /câmbio saltou/)
  assert.deepEqual(seguinte.arquivo.cambio, depois.cambio)
})

test('configuração: a liga tem que estar no endereço, e só um jeito de dizer a moeda', () => {
  const muda = (fonte) =>
    faltasDaConfiguracao({ ...config, fonte: { ...config.fonte, ...fonte } }).join()
  assert.match(muda({ pedidos: ['https://fonte.invalid/a'] }), /\{liga\}/)
  assert.match(muda({ moedaFixa: 'divine' }), /só um dos três/)
  assert.match(muda({ ligas: { pedido: 'http://fonte.invalid' } }), /fonte\.ligas/)
  assert.match(
    muda({ campos: { ...config.fonte.campos, moedaDaResposta: '', moeda: 'm' } }),
    /cambio/
  )
  for (const contato of ['https://github.com/yanrocha1', 'https://projeto.org']) {
    assert.deepEqual(faltasDaConfiguracao({ ...config, contato }), [])
  }
  for (const contato of ['http://github.com/x', 'github.com/x', 'https://x']) {
    assert.match(faltasDaConfiguracao({ ...config, contato }).join(), /contato/)
  }
})
