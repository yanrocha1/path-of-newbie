import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { gravarNoGist } from '../gravar-gist.mjs'

const GIST = 'abcdef0123456789abcdef0123456789'
const CHAVE = 'chave-inventada'
const TEXTO = '{"nome":"Único"}'
const rodar = (resposta, muda = {}) => {
  const pedidos = []
  const buscar = async (endereco, opcoes) => {
    pedidos.push({ endereco, opcoes })
    if (resposta instanceof Error) {
      throw resposta
    }
    return resposta
  }
  return {
    pedidos,
    feito: gravarNoGist({ gist: GIST, chave: CHAVE, texto: TEXTO, buscar, ...muda })
  }
}
const certo = (size = Buffer.byteLength(TEXTO)) =>
  Response.json({ files: { 'unicos.json': { size } } })

test('troca só o unicos.json daquele gist, uma vez', async () => {
  const { feito, pedidos } = rodar(certo())
  await feito
  assert.equal(pedidos.length, 1)
  const { endereco, opcoes } = pedidos[0]
  assert.equal(endereco, `https://api.github.com/gists/${GIST}`)
  assert.equal(opcoes.method, 'PATCH')
  assert.equal(opcoes.redirect, 'error')
  assert.deepEqual(JSON.parse(opcoes.body), { files: { 'unicos.json': { content: TEXTO } } })
})

test('sem chave, ou com um código estranho, nada sai', async () => {
  for (const muda of [{ chave: '' }, { gist: '' }, { gist: undefined }, { gist: '../user' }]) {
    const { feito, pedidos } = rodar(certo(), muda)
    await assert.rejects(feito, /PRECOS_GIST/)
    assert.equal(pedidos.length, 0)
  }
})

test('recusa vira um motivo claro, sem a chave dentro', async () => {
  const casos = [
    [new Response('', { status: 401 }), /venceu/],
    [new Response('', { status: 404 }), /permissão de gists/],
    [new Response('', { status: 500 }), /500/],
    [new Error(`falhou com ${CHAVE}`), /não respondeu/],
    [certo(3), /tamanho/]
  ]
  for (const [resposta, motivo] of casos) {
    await assert.rejects(rodar(resposta).feito, (erro) => {
      assert.match(erro.message, motivo)
      assert.ok(!erro.message.includes(CHAVE))
      return true
    })
  }
})

test('na rotina, a chave aparece num passo só, e nada roda antes de ligar', () => {
  const ler = (nome) => readFileSync(join(import.meta.dirname, '..', nome), 'utf8')
  const rotina = ler('../.github/workflows/precos.yml')
  assert.equal(rotina.match(/secrets\./g).length, 1)
  assert.match(
    rotina.split('- name: Gravar no gist')[1].split('- name:')[0],
    /secrets\.PRECOS_GIST_CHAVE/
  )
  assert.match(rotina, /if: vars\.PRECOS_GIST != ''/)
  assert.doesNotMatch(rotina, /pull_request|push:/)
  const horas = JSON.parse(ler('config.json')).horasEntreColetas
  const [primeira, segunda] = rotina
    .match(/cron: '23 (\d+),(\d+) \* \* \*'/)
    .slice(1)
    .map(Number)
  assert.equal(segunda - primeira, horas, 'a agenda e o config dizem o mesmo')
})
